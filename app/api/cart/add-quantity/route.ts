import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { alignCartCookieToDbId } from "@/lib/cart/align-cart-cookie";
import { reconcileSessionCartForUser } from "@/lib/cart/reconcile-on-auth";
import { CartService } from "@/src/lib/cart-service";
import { isB2BHost } from "@/lib/b2b-site";
import {
  dirtyWineAvailabilityErrorMessage,
  dirtyWineMaxOrderableQuantity,
  evaluateDirtyWineCartLines,
} from "@/lib/b2b/dirtywine-cart-availability";
import { B2B_PRODUCER_ORDERS_ENABLED } from "@/lib/b2b/flags";
import { fetchB2BPalletAssortment } from "@/lib/b2b-pallet-stock";
import { mergeB2BPackQuantity } from "@/lib/cart/bottle-pack";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

/**
 * POST /api/cart/add-quantity
 *
 * Add multiple items of the same variant to cart in a single operation.
 * This is more efficient than calling add multiple times.
 */
export async function POST(request: Request) {
  try {
    console.log("🛒 [ADD-QUANTITY] API called");

    const body = await request.json();
    const { variantId, quantity: requestedQuantity = 1, source = "producer" } = body;
    const cartSource = typeof source === "string" && source.length > 0 ? source : "producer";
    const requestHost =
      request.headers.get("x-forwarded-host") ?? request.headers.get("host");

    if (
      !B2B_PRODUCER_ORDERS_ENABLED &&
      isB2BHost(requestHost) &&
      cartSource === "producer"
    ) {
      return NextResponse.json(
        { error: "producer_orders_paused" },
        { status: 403 },
      );
    }

    console.log("🛒 [ADD-QUANTITY] Variant ID:", variantId);
    console.log("🛒 [ADD-QUANTITY] Requested quantity:", requestedQuantity);

    if (!variantId) {
      return NextResponse.json(
        { error: "No variantId provided" },
        { status: 400 },
      );
    }

    // Validate and sanitize quantity
    const quantity = Math.max(
      1,
      Math.min(99, parseInt(String(requestedQuantity)) || 1),
    );

    // Dirty Wine: single bottles allowed (ignore legacy enforcePack clients).
    const isB2B = isB2BHost(requestHost);

    console.log("🛒 [ADD-QUANTITY] Validated quantity:", quantity);

    // Extract base ID from variant ID (remove -default suffix)
    const baseId = variantId.replace("-default", "");
    console.log("🛒 [ADD-QUANTITY] Base ID:", baseId);

    // Create Supabase client
    const cookieStore = await cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          get(name: string) {
            return cookieStore.get(name)?.value;
          },
        },
      },
    );

    // Get or create cart ID
    let cartId = cookieStore.get("cv_cart_id")?.value;
    if (!cartId) {
      cartId = crypto.randomUUID();
      cookieStore.set("cv_cart_id", cartId, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 60 * 60 * 24 * 30, // 30 days
      });
      console.log("🛒 [ADD-QUANTITY] Created new cart ID:", cartId);
    }

    // Ensure cart exists in database
    const {
      data: { user: authUser },
    } = await supabase.auth.getUser();
    const userId = authUser?.id ?? null;

    let dbCartId: string | undefined;
    if (userId) {
      try {
        const reconciled = await reconcileSessionCartForUser({
          userId,
          sessionId: cartId ?? null,
        });
        if (reconciled.cartId) dbCartId = reconciled.cartId;
      } catch (reconcileError) {
        console.warn(
          "🛒 [ADD-QUANTITY] reconcile:",
          reconcileError instanceof Error
            ? reconcileError.message
            : reconcileError,
        );
      }
    }

    const { data: existingCart } = dbCartId
      ? { data: null }
      : await supabase
          .from("carts")
          .select("id, user_id")
          .eq("session_id", cartId)
          .maybeSingle();

    if (dbCartId) {
      console.log("🛒 [ADD-QUANTITY] Using reconciled user cart:", dbCartId);
    } else if (!existingCart) {
      const insertPayload: {
        session_id: string;
        user_id?: string;
        updated_at: string;
      } = {
        session_id: cartId,
        updated_at: new Date().toISOString(),
      };
      if (userId) insertPayload.user_id = userId;

      const { data: newCart, error: createError } = await supabase
        .from("carts")
        .insert(insertPayload)
        .select("id")
        .single();

      if (createError) {
        console.error("🛒 [ADD-QUANTITY] Error creating cart:", createError);
        return NextResponse.json(
          { error: "Failed to create cart" },
          { status: 500 },
        );
      }

      dbCartId = newCart.id;
      console.log("🛒 [ADD-QUANTITY] Created new cart:", dbCartId);
    } else {
      dbCartId = existingCart.id;
      console.log("🛒 [ADD-QUANTITY] Using existing cart:", dbCartId);
      if (userId && !existingCart.user_id) {
        await supabase
          .from("carts")
          .update({
            user_id: userId,
            updated_at: new Date().toISOString(),
          })
          .eq("id", dbCartId);
      }
    }

    // Check if item already exists in cart with same source
    // First try with source column (new schema)
    let existingItem = null;
    let hasSourceColumn = true;
    
    try {
      const { data, error } = await supabase
        .from("cart_items")
        .select("id, quantity, source")
        .eq("cart_id", dbCartId)
        .eq("wine_id", baseId)
        .eq("source", source)
        .maybeSingle();
      
      if (error && error.code === "42703") {
        // Column "source" does not exist - fallback to old schema
        hasSourceColumn = false;
        console.log("🛒 [ADD-QUANTITY] Source column not found, using old schema");
      } else if (data) {
        existingItem = data;
      }
    } catch (err) {
      // If source column doesn't exist, fallback to old schema
      hasSourceColumn = false;
      console.log("🛒 [ADD-QUANTITY] Source column not found, using old schema");
    }

    // If source column doesn't exist, check without source
    if (!hasSourceColumn && !existingItem) {
      const { data: oldItem } = await supabase
        .from("cart_items")
        .select("id, quantity")
        .eq("cart_id", dbCartId)
        .eq("wine_id", baseId)
        .maybeSingle();
      
      if (oldItem) {
        existingItem = oldItem;
      }
    }

    const nextQuantityWithoutCap = existingItem
      ? isB2B
        ? mergeB2BPackQuantity(existingItem.quantity, quantity)
        : existingItem.quantity + quantity
      : quantity;

    if (isB2B) {
      const assortment = await fetchB2BPalletAssortment(getSupabaseAdmin());
      const maxQty = dirtyWineMaxOrderableQuantity(baseId, assortment);
      if (maxQty <= 0) {
        const issue = evaluateDirtyWineCartLines(
          [{ wineId: baseId, quantity: 1 }],
          assortment,
        )[0];
        return NextResponse.json(
          {
            error: issue
              ? dirtyWineAvailabilityErrorMessage(issue)
              : "This wine is not available on Dirty Wine.",
            code: issue?.reason ?? "hidden",
          },
          { status: 409 },
        );
      }
      if (nextQuantityWithoutCap > maxQty) {
        return NextResponse.json(
          {
            error: dirtyWineAvailabilityErrorMessage({
              wineId: baseId,
              reason: "quantity_exceeds_stock",
              remaining: maxQty,
              requested: nextQuantityWithoutCap,
            }),
            code: "quantity_exceeds_stock",
            remaining: maxQty,
          },
          { status: 409 },
        );
      }
    }

    if (existingItem) {
      // Item exists - increment quantity by requested amount.
      const newQuantity = nextQuantityWithoutCap;
      console.log(
        "🛒 [ADD-QUANTITY] Item exists, incrementing from",
        existingItem.quantity,
        "to",
        newQuantity,
        isB2B ? "(B2B merge)" : "",
      );

      const { error: updateError } = await supabase
        .from("cart_items")
        .update({
          quantity: newQuantity,
          ...(hasSourceColumn ? { source } : {}),
        })
        .eq("id", existingItem.id);

      if (updateError) {
        console.error(
          "🛒 [ADD-QUANTITY] Error updating quantity:",
          updateError,
        );
        return NextResponse.json(
          { error: "Failed to update quantity", details: updateError.message },
          { status: 500 },
        );
      }
    } else {
      // Item doesn't exist - insert with requested quantity
      console.log(
        "🛒 [ADD-QUANTITY] Item not in cart, inserting with quantity",
        quantity,
        "and source",
        source,
      );

      const insertData: any = {
        cart_id: dbCartId,
        wine_id: baseId,
        quantity: quantity,
      };

      // Only include source if column exists
      if (hasSourceColumn) {
        insertData.source = source;
      }

      const { error: insertError } = await supabase
        .from("cart_items")
        .insert(insertData);

      if (insertError) {
        console.error("🛒 [ADD-QUANTITY] Error inserting item:", insertError);
        return NextResponse.json(
          { error: "Failed to add item", details: insertError.message },
          { status: 500 },
        );
      }
    }

    console.log("🛒 [ADD-QUANTITY] Successfully added/updated item");

    // Touch ownership in parallel with cart reload — do not block the response
    // on a second sequential round-trip before getCart.
    const { bindCartOwnerAndTouch } = await import(
      "@/lib/cart/reconcile-on-auth"
    );
    // Guest adds skip reconcile. Align once here so cv_cart_id becomes carts.id.
    // Logged-in adds already aligned inside reconcile; a matching cookie no-ops.
    if (dbCartId) await alignCartCookieToDbId(dbCartId);
    const touchPromise = bindCartOwnerAndTouch(dbCartId, userId);
    // Same pricing as checkout/quote: member + early-bird via getCart().
    // Never skip early-bird here — drawer must match charged wine totals.
    const cart = await CartService.getCart({
      cartDbId: dbCartId,
    });
    await touchPromise;
    if (!cart) {
      return NextResponse.json(
        { error: "Failed to load cart" },
        { status: 500 },
      );
    }

    console.log("🛒 [ADD-QUANTITY] Cart loaded:", {
      items: cart.lines.length,
      totalQuantity: cart.totalQuantity,
      total: cart.cost.totalAmount.amount,
    });

    return NextResponse.json({
      success: true,
      cart,
    });
  } catch (error) {
    console.error("🛒 [ADD-QUANTITY] Error:", error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 },
    );
  }
}
