import * as React from "react";
import { cn } from "@/lib/utils";

// Ledger table: one strong rule under the headings, hairlines between rows,
// tabular figures (set globally for <table>).
const Table = React.forwardRef<HTMLTableElement, React.HTMLAttributes<HTMLTableElement>>(({ className, ...props }, ref) => (
  <div className="relative w-full overflow-x-auto">
    <table ref={ref} className={cn("w-full caption-bottom border-collapse text-sm", className)} {...props} />
  </div>
));
Table.displayName = "Table";

const section = (Tag: "thead" | "tbody" | "tfoot", name: string, base: string) => {
  const C = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(({ className, ...props }, ref) => (
    <Tag ref={ref} className={cn(base, className)} {...props} />
  ));
  C.displayName = name;
  return C;
};
const TableHeader = section("thead", "TableHeader", "border-b-[1.5px] border-slate-900 [&_tr:hover]:bg-transparent [&_tr]:border-0");
const TableBody = section("tbody", "TableBody", "[&_tr:last-child]:border-0");
const TableFooter = section("tfoot", "TableFooter", "border-t-[1.5px] border-slate-900 font-semibold");

const TableRow = React.forwardRef<HTMLTableRowElement, React.HTMLAttributes<HTMLTableRowElement>>(({ className, ...props }, ref) => (
  <tr ref={ref} className={cn("border-b border-slate-200 transition-colors hover:bg-primary-50/60 data-[state=selected]:bg-primary-50", className)} {...props} />
));
TableRow.displayName = "TableRow";

const TableHead = React.forwardRef<HTMLTableCellElement, React.ThHTMLAttributes<HTMLTableCellElement>>(({ className, ...props }, ref) => (
  <th ref={ref} className={cn("whitespace-nowrap px-3 pb-2 pt-1 text-left align-bottom text-[12.5px] font-semibold text-slate-600 first:pl-0 last:pr-0", className)} {...props} />
));
TableHead.displayName = "TableHead";

const TableCell = React.forwardRef<HTMLTableCellElement, React.TdHTMLAttributes<HTMLTableCellElement>>(({ className, ...props }, ref) => (
  <td ref={ref} className={cn("px-3 py-2.5 align-middle first:pl-0 last:pr-0", className)} {...props} />
));
TableCell.displayName = "TableCell";

const TableCaption = React.forwardRef<HTMLTableCaptionElement, React.HTMLAttributes<HTMLTableCaptionElement>>(({ className, ...props }, ref) => (
  <caption ref={ref} className={cn("mt-3 text-left text-[13px] text-slate-500", className)} {...props} />
));
TableCaption.displayName = "TableCaption";

export { Table, TableHeader, TableBody, TableFooter, TableHead, TableRow, TableCell, TableCaption };
