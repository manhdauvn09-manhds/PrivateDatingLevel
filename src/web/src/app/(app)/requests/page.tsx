// Default route → redirect to /requests/incoming.
import { redirect } from "next/navigation";

export default function RequestsIndex() {
  redirect("/requests/incoming");
}
