import type { Route } from "./+types/uninstalled";
import { authenticate } from "../../../shopify.server";
import { db } from "app/db";
import { sessionTable } from "app/db/schema";
import { eq } from "drizzle-orm";

export const action = async ({ request }: Route.ActionArgs) => {
  const { shop, topic } = await authenticate.webhook(request);

  console.log(`Received ${topic} webhook for ${shop}`);

  // Authenticated retries and invalid refresh tokens can both yield no session.
  // Always remove this shop's sessions; deleting an already-empty set is safe.
  await db.delete(sessionTable).where(eq(sessionTable.shop, shop));

  return new Response();
};
