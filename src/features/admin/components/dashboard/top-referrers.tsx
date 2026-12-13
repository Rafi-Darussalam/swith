import { formatInteger } from "@/features/admin/components/dashboard/formatters";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const rows = [
  { host: "news.ycombinator.com", sessions: 1420 },
  { host: "t.co", sessions: 980 },
  { host: "github.com", sessions: 760 },
  { host: "producthunt.com", sessions: 540 },
  { host: "reddit.com", sessions: 410 },
] as const;

export function TopReferrers() {
  return (
    <Card className="dark:bg-transparent">
      <CardHeader>
        <CardTitle className="text-balance">Top referrers</CardTitle>
        <CardDescription className="text-pretty">
          External sites sending the most attributed sessions.
        </CardDescription>
      </CardHeader>
      <CardContent className="p-0 pb-2">
        <Table className="border-t">
          <TableCaption className="sr-only">
            Top referrer domains by attributed sessions.
          </TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-6" scope="col">
                Host
              </TableHead>
              <TableHead className="pr-6 text-end tabular-nums" scope="col">
                Sessions
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow className="hover:bg-transparent" key={row.host}>
                <TableCell className="max-w-[220px] truncate pl-6 font-medium">
                  <span className="text-xs">{row.host}</span>
                </TableCell>
                <TableCell className="text-muted-foreground pr-6 text-end text-xs tabular-nums">
                  {formatInteger(row.sessions)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>

    </Card>
  );
}
