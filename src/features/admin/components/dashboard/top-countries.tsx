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
import { formatInteger } from "@/features/admin/components/dashboard/formatters";

const rows = [
  { code: "US", visits: 6120, delta: 5.2 },
  { code: "DE", visits: 2840, delta: 8.1 },
  { code: "GB", visits: 1960, delta: -1.4 },
  { code: "FR", visits: 1420, delta: 3.6 },
  { code: "CA", visits: 1180, delta: 0.9 },
  { code: "NL", visits: 890, delta: 12.2 },
] as const;

const regionNames = new Intl.DisplayNames(["en"], { type: "region" });

const getFlagEmoji = (countryCode: string) =>
  String.fromCodePoint(
    ...countryCode
      .toUpperCase()
      .split("")
      .map((character) => 127_397 + character.charCodeAt(0))
  );

export function TopCountries() {
  return (
    <Card className="md:col-span-2 dark:bg-transparent">
      <CardHeader>
        <CardTitle className="text-balance">Top countries</CardTitle>
        <CardDescription className="text-pretty">
          Top countries in the last 12 months.
        </CardDescription>
      </CardHeader>
      <CardContent className="p-0 pb-2">
        <Table className="border-t">
          <TableCaption className="sr-only">
            Top countries by visits with year-over-year change.
          </TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-6" scope="col">
                Country
              </TableHead>
              <TableHead className="text-end tabular-nums" scope="col">
                Visits
              </TableHead>
              <TableHead className="pr-6 text-end" scope="col">
                Change
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow className="hover:bg-transparent" key={row.code}>
                <TableCell className="max-w-[220px] truncate pl-6 font-medium">
                  <span className="inline-flex max-w-full items-center gap-2">
                    <span aria-hidden="true">{getFlagEmoji(row.code)}</span>
                    <span className="min-w-0 truncate text-xs">
                      {regionNames.of(row.code) ?? row.code}
                    </span>
                  </span>
                </TableCell>
                <TableCell className="text-muted-foreground text-end text-xs tabular-nums">
                  {formatInteger(row.visits)}
                </TableCell>
                <TableCell className="text-muted-foreground pr-6 text-end text-xs">
                  <span className="tabular-nums">
                    {row.delta > 0 ? "+" : ""}
                    {row.delta}%
                  </span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
