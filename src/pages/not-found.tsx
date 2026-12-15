import { Link } from "react-router"
import { Page } from "@/components/page"

export function NotFound({ what = "There is nothing at this address." }: { what?: string }) {
  return (
    <Page title="Not found">
      <p>{what} <Link to="/" className="text-primary underline underline-offset-2">Go to your sessions</Link></p>
    </Page>
  )
}
