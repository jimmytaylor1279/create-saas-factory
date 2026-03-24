import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getStripe, getOrCreateCustomer } from "@/lib/stripe";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { validateCsrfToken } from "@/lib/csrf";

export async function POST(request: Request) {
  try {
    // CSRF protection
    const csrfValid = await validateCsrfToken(request);
    if (!csrfValid) {
      return NextResponse.json(
        { error: "Invalid CSRF token" },
        { status: 403 }
      );
    }

    // Rate limiting
    const ip = getClientIp(request);
    const { success } = await rateLimit(`checkout:${ip}`, {
      limit: 10,
      windowSeconds: 60,
    });
    if (!success) {
      return NextResponse.json(
        { error: "Too many requests" },
        { status: 429 }
      );
    }

    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { priceId, type = "subscription" } = await request.json();
    if (!priceId) {
      return NextResponse.json(
        { error: "Price ID is required" },
        { status: 400 }
      );
    }

    if (!["subscription", "payment"].includes(type)) {
      return NextResponse.json(
        { error: "Type must be 'subscription' or 'payment'" },
        { status: 400 }
      );
    }

    const customerId = await getOrCreateCustomer(
      session.user.id,
      session.user.email!,
      session.user.name
    );

    const checkoutSession = await getStripe().checkout.sessions.create({
      customer: customerId,
      mode: type as "subscription" | "payment",
      payment_method_types: ["card"],
      line_items: [
        {
          price: priceId,
          quantity: 1,
        },
      ],
      success_url: `${process.env.NEXT_PUBLIC_APP_URL}/dashboard?checkout=success`,
      cancel_url: `${process.env.NEXT_PUBLIC_APP_URL}/billing?checkout=canceled`,
      metadata: {
        userId: session.user.id,
        type,
      },
    });

    return NextResponse.json({ url: checkoutSession.url });
  } catch (error) {
    console.error("Checkout error:", error);
    return NextResponse.json(
      { error: "Failed to create checkout session" },
      { status: 500 }
    );
  }
}
