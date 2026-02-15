import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useEffect, useState } from "react";

function truncateString(str: string, maxLength: number) {
  if (str.length > maxLength) {
    return str.slice(0, maxLength) + '...';
  }
  return str;
}

export default function PlaceholderContent({ data }: any) {
  const [icons, setIcons] = useState<any[]>([]);

  useEffect(() => {
    // Fetch icons from the API
    fetch(`${process.env.NEXT_PUBLIC_SERVER_URL}/api/wallets/tokens`)
      .then((response) => response.json())
      .then((data) => {
        setIcons(data);
      })
      .catch((error) => {
        console.error("Error fetching icons:", error);
      });
  }, []);

  const findIcon = (symbol: string) => {
    const match = icons.find((icon: any) => icon.symbol === symbol);
    return match ? match.icon : null;
  };

  return (
    <Card className="rounded-lg border-none mt-6">
      <CardContent className="p-6">
        <Table>
          <TableCaption></TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[100px]">S. No.</TableHead>
              <TableHead>Wallet Name</TableHead>
              <TableHead>TimeStamp</TableHead>
              <TableHead>From</TableHead>
              <TableHead>To</TableHead>
              <TableHead>%</TableHead>
              <TableHead>Value</TableHead>
              <TableHead>Hash</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data?.map((invoice: any, id: number) => {
              const fromIcon = findIcon(truncateString(invoice.from,15));
              const toIcon = findIcon(truncateString(invoice.to,15));

              return (
                <TableRow key={invoice.invoice}>
                  <TableCell className="font-medium">{invoice.sno}</TableCell>
                  <TableCell>{invoice.wallet_name}</TableCell>
                  <TableCell>{invoice.timestamp}</TableCell>
                  <TableCell>
                    <span className="flex items-center">
                    {fromIcon && (
                      <div className="w-6 h-6 rounded-full overflow-hidden mr-2">
                        <img
                          src={fromIcon}
                          alt={truncateString(invoice.from,15)}
                          className="w-full h-full object-cover"
                          />
                      </div>
                    )}
                    {truncateString(invoice.from,15)}
                    </span>
                  </TableCell>
                  <TableCell className="flex items-center">
                    <span className="flex items-center">
                    {toIcon && (
                      <div className="w-6 h-6 rounded-full overflow-hidden mr-2">
                        <img
                          src={toIcon}
                          alt={truncateString(invoice.to,15)}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    {truncateString(invoice.to,15)}
                    </span>

                  </TableCell>
                  <TableCell className="truncate">{invoice["%"]}</TableCell>
                  <TableCell className="truncate">{invoice.value}</TableCell>
                  <TableCell className="truncate"><a href={"https://basescan.org/tx/"+invoice.hash} target="_blank">{invoice.hash}</a></TableCell>
                </TableRow>
              );
            })}
          </TableBody>
          <TableFooter>
            <TableRow></TableRow>
          </TableFooter>
        </Table>
      </CardContent>
    </Card>
  );
}
