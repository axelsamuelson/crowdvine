import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { alignCartCookieToDbId } from "@/lib/cart/align-cart-cookie";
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

export async function POST(request: Request) {
  try {
    console.log("🔧 Simple add API called");

    const body = await request.json();
    const { variantId } = body;

    const requestHost =
      request.headers.get("x-forwarded-host") ?? request.headers.get("host");
    if (!B2B_PRODUCER_ORDERS_ENABLED && isB2BHost(requestHost)) {
      return NextResponse.json(
        { error: "producer_orders_paused" },
        { status: 403 },
      );
    }

    console.log("🔧 Variant ID:", variantId);

    if (!variantId) {
      return NextResponse.json(
        { error: "No variantId provided" },
        { status: 400 },
      );
    }

    // Dirty Wine: single bottles allowed (ignore legacy enforcePack).
    const isB2B = isB2BHost(requestHost);
    const addQuantity = 1;

    // Extract base ID from variant ID (remove -default suffix)
    const baseId = variantId.replace("-default", "");
    console.log("🔧 Base ID:", baseId);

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

    console.log("🔧 Supabase client created");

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
    }
    console.log("🔧 Cart ID:", cartId);

    const {
      data: { user: authUser },
    } = await supabase.auth.getUser();
    const userId = authUser?.id ?? null;

    // Ensure cart exists
    const { data: existingCart } = await supabase
      .from("carts")
      .select("id, user_id")
      .eq("session_id", cartId)
      .maybeSingle();

    let dbCartId;
    if (!existingCart) {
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
        console.error("🔧 Error creating cart:", createError);
        return NextResponse.json(
          { error: "Failed to create cart" },
          { status: 500 },
        );
      }

      dbCartId = newCart.id;
      console.log("🔧 New cart created:", dbCartId);
    } else {
      dbCartId = existingCart.id;
      console.log("🔧 Existing cart found:", dbCartId);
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

    // Check if item already exists with producer source (default for backwards compatibility)
    const { data: existingItem } = await supabase
      .from("cart_items")
      .select("id, quantity")
      .eq("cart_id", dbCartId)
      .eq("wine_id", baseId)
      .eq("source", "producer")
      .maybeSingle();

    const nextQuantityWithoutCap = existingItem
      ? isB2B
        ? mergeB2BPackQuantity(existingItem.quantity, addQuantity)
        : existingItem.quantity + addQuantity
      : addQuantity;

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
      const newQuantity = nextQuantityWithoutCap;
      // Increment existing quantity
      console.log(
        "🔧 Item exists, incrementing from",
        existingItem.quantity,
        "to",
        newQuantity,
      );
      const { error: updateError } = await supabase
        .from("cart_items")
        .update({
          quantity: newQuantity,
          source: "producer",
        })
        .eq("id", existingItem.id);

      if (updateError) {
        console.error("🔧 Error updating item:", updateError);
        return NextResponse.json(
          { error: "Failed to update item" },
          { status: 500 },
        );
      }
    } else {
      // Insert new item
      console.log("🔧 New item, inserting with quantity", addQuantity);
      const { error: insertError } = await supabase.from("cart_items").insert({
        cart_id: dbCartId,
        wine_id: baseId,
        quantity: addQuantity,
        source: "producer",
      });

      if (insertError) {
        console.error("🔧 Error inserting item:", insertError);
        return NextResponse.json(
          { error: "Failed to add item" },
          { status: 500 },
        );
      }
    }

    const { bindCartOwnerAndTouch } = await import(
      "@/lib/cart/reconcile-on-auth"
    );
    console.log("🔧 Item added/updated successfully");

    await alignCartCookieToDbId(dbCartId);
    const touchPromise = bindCartOwnerAndTouch(dbCartId, userId);
    // Same pricing as checkout/quote: member + early-bird via getCart().
    // Never skip early-bird here — that made the drawer show list totals
    // (e.g. 107×6=642) while checkout charged discounted wine (86×6=516).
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

    console.log(
      "🔧 Cart loaded with",
      cart.lines.length,
      "items, total quantity:",
      cart.totalQuantity,
    );

    return NextResponse.json({
      success: true,
      cart,
    });
  } catch (error) {
    console.error("🔧 Simple add API error:", error);
    console.error(
      "🔧 Error stack:",
      error instanceof Error ? error.stack : "No stack trace",
    );
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 },
    );
  }
}
