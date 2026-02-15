import PlaceholderContent from "@/components/demo/placeholder-content";
import { invoices } from "@/lib/invoice";
import React from "react";

const Wallet = () => {
  return (
    <div>
      <PlaceholderContent data={invoices} />
    </div>
  );
};

export default Wallet;
