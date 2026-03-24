import { NextResponse } from "next/server";

const spec = {
  openapi: "3.0.3",
  info: {
    title: "SaaS API",
    version: "1.0.0",
    description: "Auto-generated API documentation for this SaaS application.",
  },
  servers: [
    {
      url: "{baseUrl}",
      variables: {
        baseUrl: {
          default: "http://localhost:3000",
          description: "API base URL",
        },
      },
    },
  ],
  paths: {
    "/api/health": {
      get: {
        summary: "Health check",
        tags: ["System"],
        responses: {
          "200": {
            description: "Service is healthy",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    status: { type: "string", example: "ok" },
                    timestamp: { type: "string", format: "date-time" },
                  },
                },
              },
            },
          },
        },
      },
    },
    "/api/auth/register": {
      post: {
        summary: "Register a new user",
        tags: ["Auth"],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "password", "name"],
                properties: {
                  email: { type: "string", format: "email" },
                  password: { type: "string", minLength: 6 },
                  name: { type: "string" },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "Registration processed (always returns 200 to prevent enumeration)" },
          "400": { description: "Validation error" },
          "403": { description: "Invalid CSRF token" },
          "429": { description: "Too many requests" },
        },
      },
    },
    "/api/auth/[...nextauth]": {
      get: {
        summary: "NextAuth.js authentication endpoints",
        tags: ["Auth"],
        description:
          "Handles sign-in, sign-out, session, and OAuth callbacks via NextAuth.js.",
        responses: {
          "200": { description: "Auth response" },
        },
      },
      post: {
        summary: "NextAuth.js authentication endpoints",
        tags: ["Auth"],
        responses: {
          "200": { description: "Auth response" },
        },
      },
    },
    "/api/user/profile": {
      patch: {
        summary: "Update user profile",
        tags: ["User"],
        security: [{ session: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  name: { type: "string", minLength: 1, maxLength: 100 },
                },
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Profile updated",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    user: {
                      type: "object",
                      properties: {
                        id: { type: "string" },
                        name: { type: "string" },
                        email: { type: "string" },
                      },
                    },
                  },
                },
              },
            },
          },
          "401": { description: "Unauthorized" },
          "429": { description: "Too many requests" },
        },
      },
    },
    "/api/billing/plans": {
      get: {
        summary: "List available subscription plans",
        tags: ["Billing"],
        responses: {
          "200": {
            description: "List of plans",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    plans: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          id: { type: "string" },
                          name: { type: "string" },
                          description: { type: "string" },
                          price: { type: "integer", description: "Price in cents" },
                          currency: { type: "string" },
                          interval: { type: "string" },
                          features: { type: "array", items: { type: "string" } },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    "/api/billing/checkout": {
      post: {
        summary: "Create a Stripe checkout session",
        tags: ["Billing"],
        security: [{ session: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["priceId"],
                properties: {
                  priceId: { type: "string", description: "Stripe Price ID" },
                  type: {
                    type: "string",
                    enum: ["subscription", "payment"],
                    default: "subscription",
                    description: "Checkout mode: subscription or one-time payment",
                  },
                },
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Checkout session URL",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    url: { type: "string", format: "uri" },
                  },
                },
              },
            },
          },
          "401": { description: "Unauthorized" },
          "429": { description: "Too many requests" },
        },
      },
    },
    "/api/billing/portal": {
      post: {
        summary: "Create a Stripe customer portal session",
        tags: ["Billing"],
        security: [{ session: [] }],
        responses: {
          "200": {
            description: "Portal session URL",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    url: { type: "string", format: "uri" },
                  },
                },
              },
            },
          },
          "401": { description: "Unauthorized" },
        },
      },
    },
    "/api/billing/webhook": {
      post: {
        summary: "Stripe webhook handler",
        tags: ["Billing"],
        description: "Receives and processes Stripe webhook events.",
        responses: {
          "200": { description: "Event processed" },
          "400": { description: "Invalid signature" },
        },
      },
    },
    "/api/admin/stats": {
      get: {
        summary: "Get admin dashboard statistics",
        tags: ["Admin"],
        security: [{ session: [] }],
        description: "Returns user counts, subscription metrics, and revenue data. Requires ADMIN role.",
        responses: {
          "200": {
            description: "Admin statistics",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    totalUsers: { type: "integer" },
                    newUsersToday: { type: "integer" },
                    recentSignups: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          id: { type: "string" },
                          name: { type: "string" },
                          email: { type: "string" },
                          createdAt: { type: "string", format: "date-time" },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          "401": { description: "Unauthorized" },
          "403": { description: "Forbidden - requires ADMIN role" },
        },
      },
    },
  },
  components: {
    securitySchemes: {
      session: {
        type: "apiKey",
        in: "cookie",
        name: "next-auth.session-token",
        description: "NextAuth.js session cookie",
      },
    },
  },
};

export async function GET() {
  return NextResponse.json(spec, {
    headers: {
      "Cache-Control": "public, max-age=3600",
    },
  });
}
