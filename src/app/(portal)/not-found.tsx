import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div>
      <PageHeader title="There is no page here" description="The link may be old, or the record may have been removed." />
      <Button asChild><Link href="/">Go to the overview</Link></Button>
    </div>
  );
}
