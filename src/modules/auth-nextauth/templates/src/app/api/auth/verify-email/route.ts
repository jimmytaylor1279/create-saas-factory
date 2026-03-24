import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { rateLimit, getClientIp } from "@/lib/rate-limit";

const verifySchema = z.object({
  token: z.string().min(1, "Token is required"),
});

async function verifyEmail(token: string) {
  // Find the verification token
  const verificationToken = await prisma.verificationToken.findFirst({
    where: { token },
  });

  if (!verificationToken) {
    return { error: "Invalid or expired verification token.", status: 400 };
  }

  // Check if token has expired
  if (verificationToken.expires < new Date()) {
    // Clean up expired token
    await prisma.verificationToken.delete({
      where: {
        identifier_token: {
          identifier: verificationToken.identifier,
          token: verificationToken.token,
        },
      },
    });
    return { error: "Verification token has expired. Please request a new one.", status: 400 };
  }

  // Mark user's email as verified and delete the token atomically
  await prisma.$transaction([
    prisma.user.update({
      where: { email: verificationToken.identifier },
      data: { emailVerified: new Date() },
    }),
    prisma.verificationToken.delete({
      where: {
        identifier_token: {
          identifier: verificationToken.identifier,
          token: verificationToken.token,
        },
      },
    }),
  ]);

  return { success: true };
}

// GET handler — for clicking the link in the verification email
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const token = url.searchParams.get("token");

    const ip = getClientIp(request);
    const { success: rateLimitOk } = await rateLimit(`verify-email:${ip}`, {
      limit: 10,
      windowSeconds: 300,
    });
    if (!rateLimitOk) {
      return new NextResponse("Too many requests. Please try again later.", { status: 429 });
    }

    if (!token) {
      return new NextResponse("Missing token.", { status: 400 });
    }

    const result = await verifyEmail(token);

    if (result.error) {
      // Redirect to login with error
      const loginUrl = new URL("/login", process.env.NEXT_PUBLIC_APP_URL || request.url);
      loginUrl.searchParams.set("error", result.error);
      return NextResponse.redirect(loginUrl.toString());
    }

    // Redirect to login with success message
    const loginUrl = new URL("/login", process.env.NEXT_PUBLIC_APP_URL || request.url);
    loginUrl.searchParams.set("verified", "true");
    return NextResponse.redirect(loginUrl.toString());
  } catch (error) {
    console.error("Email verification error:", error);
    return new NextResponse("Internal server error", { status: 500 });
  }
}

// POST handler — for programmatic verification
export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const { success: rateLimitOk } = await rateLimit(`verify-email:${ip}`, {
      limit: 10,
      windowSeconds: 300,
    });
    if (!rateLimitOk) {
      return NextResponse.json(
        { error: "Too many requests. Please try again later." },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsed = verifySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0].message },
        { status: 400 }
      );
    }

    const result = await verifyEmail(parsed.data.token);

    if (result.error) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status }
      );
    }

    return NextResponse.json({
      message: "Email verified successfully.",
    });
  } catch (error) {
    console.error("Email verification error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
