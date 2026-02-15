import {
  Tag,
  Users,
  Settings,
  Bookmark,
  SquarePen,
  LayoutGrid,
} from "lucide-react";

type Submenu = {
  href: string;
  label: string;
  active: boolean;
};

type Menu = {
  href: string;
  label: string;
  active: boolean;
  icon: any;
  submenus: Submenu[];
};

type Group = {
  groupLabel: string;
  menus: Menu[];
};
// @refresh reset
export function getMenuList(
  pathname: string,
  wallets: { base: any[]; eth: any[] }
): Group[] {
  return [
    {
      groupLabel: "Wallets",
      menus: [
        {
          href: "",
          label: "Base",
          active: pathname.includes("/base"),
          icon: SquarePen,
          submenus: wallets.base.map((wallet) => ({
            href: `/base/?wallet=${wallet.name.toLowerCase()}`,
            label: wallet.name,
            active: pathname === `/base/?wallet=${wallet.name.toLowerCase()}`,
          })),
        },
        {
          href: "/eth",
          label: "Eth",
          active: pathname.includes("/eth"),
          icon: SquarePen,
          submenus: wallets.eth.map((wallet) => ({
            href: `/eth/?wallet=${wallet.name.toLowerCase()}`,
            label: wallet.name,
            active: pathname === `/eth/?wallet=${wallet.name.toLowerCase()}`,
          })),
        },
      ],
    },
    {
      groupLabel: "",
      menus: [
        {
          href: "/all",
          label: "All Transactions",
          active: false, //pathname.includes("/users"),
          icon: Users,
          submenus: [],
        },
      ],
    },
  ];
}
