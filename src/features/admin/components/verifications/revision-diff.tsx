import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { RevisionFieldComparison } from "@/modules/profile/verification-service";

import { REVISION_FIELD_LABELS, formatRevisionValue } from "../../lib/format";

export const RevisionDiff = ({ diff }: { diff: RevisionFieldComparison[] }) => (
  <Card>
    <CardHeader>
      <CardTitle>Perbandingan revisi</CardTitle>
    </CardHeader>
    <CardContent>
      {diff.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          Tidak ada perubahan data usaha dibanding profil aktif.
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Field</TableHead>
              <TableHead>Data lama</TableHead>
              <TableHead>Data baru</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {diff.map((row) => (
              <TableRow key={row.field}>
                <TableCell className="font-medium">
                  {REVISION_FIELD_LABELS[row.field] ?? row.field}
                </TableCell>
                <TableCell className="text-muted-foreground line-through">
                  {formatRevisionValue(row.field, row.previousValue)}
                </TableCell>
                <TableCell>
                  {formatRevisionValue(row.field, row.nextValue)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </CardContent>
  </Card>
);
