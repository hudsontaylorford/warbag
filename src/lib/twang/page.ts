import "server-only";
import { notFound } from "next/navigation";
import { requireUser } from "../session";
import { canUseTwang } from "./songs";

/** For Twang pages: the signed-in person with app access, else "not found". */
export async function requireTwang(path: string) {
  const user = await requireUser(path);
  const actor = { id: user.id, isAdmin: user.isAdmin === true, peopleManager: user.isPeopleManager === true };
  if (!(await canUseTwang(actor))) notFound();
  return { user, actor };
}
