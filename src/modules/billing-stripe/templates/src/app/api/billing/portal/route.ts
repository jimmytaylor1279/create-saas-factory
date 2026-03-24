import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getStripe, getOrCreateCustomer } from "@/lib/stripe";
import { validateCsrfToken } from "@/lib/csrf";

export async function POST(_request: Request) {
  try {
    // CSRF protection
    const csrfValid = await validateCsrfToken(_request);
    if (!csrfValid) {
      return NextResponse.json(
        { error: "Invalid CSRF token" },
        { status: 403 }
      );
    }

    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const customerId = await getOrCreateCustomer(
      session.user.id,
      session.user.email!,
      session.user.name
    );

    const portalSession = await getStripe().billingPortal.sessions.create({
      customer: customerId,
      return_url: `${process.env.NEXT_PUBLIC_APP_URL}/billing`,
    });

    return NextResponse.json({ url: portalSession.url });
  } catch (error) {
    console.error("Portal error:", error);
    return NextResponse.json(
      { error: "Failed to create portal session" },
      { status: 500 }
    );
  }
}
