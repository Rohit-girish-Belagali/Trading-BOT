"use client";

import { useState, useEffect } from "react";
import { LogOut, Play, Square, Pencil, List, Trash, Settings } from "lucide-react";
import axios from "axios";
import Link from "next/link";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
} from "@/components/ui/tooltip";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/use-toast";

type WalletChain = "base" | "eth" | "sol";

interface Wallet {
  id: string;
  name: string;
  chain: WalletChain;
  pvt: string;
  target: string;
}

interface MenuProps {
  isOpen: boolean | undefined;
}

export function Menu({ isOpen }: MenuProps) {
  const [walletName, setWalletName] = useState("");
  const [walletChain, setWalletChain] = useState<WalletChain>("base");
  const [walletPK, setWalletPK] = useState("");
  const [walletTarget, setWalletTarget] = useState("");

  const { toast } = useToast();

  const [wallets, setWallets] = useState<{
    base: Wallet[];
    eth: Wallet[];
    sol: Wallet[];
  }>({
    base: [],
    eth: [],
    sol: [],
  });

  const [editingWallet, setEditingWallet] = useState<Wallet | null>(null);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [isBotRunning, setIsBotRunning] = useState(false);

  const fetchWallets = async () => {
    try {
      const response = await axios.get(`${process.env.NEXT_PUBLIC_SERVER_URL}/api/wallets`);
      setWallets({
        base: response.data.filter((wallet: Wallet) => wallet.chain === "base"),
        eth: response.data.filter((wallet: Wallet) => wallet.chain === "eth"),
        sol: response.data.filter((wallet: Wallet) => wallet.chain === "sol"),
      });
    } catch (error) {
      console.error("Error fetching wallets:", error);
    }
  };
  

  const fetchBotStatus = async () => {
    try {
      const response = await axios.get(`${process.env.NEXT_PUBLIC_SERVER_URL}/api/status`);
      setIsBotRunning(response.data.isBotRunning);
    } catch (error) {
      console.error("Error fetching bot status:", error);
    }
  };

  useEffect(() => {
    fetchWallets();
    fetchBotStatus();
  }, []);

  const handleOpenAddDialog = () => {
    setWalletName("");
    setWalletChain("base");
    setWalletPK("");
    setWalletTarget("");
    setIsAddDialogOpen(true);
  };

  const handleAddWallet = async () => {
    try {
      const newWallet: Wallet = {
        id: "",
        name: walletName,
        chain: walletChain,
        pvt: walletPK,
        target: walletTarget,
      };

      const response = await axios.post(
        `${process.env.NEXT_PUBLIC_SERVER_URL}/api/wallets`,
        newWallet
      );

      if (response.status === 201) {
        toast({
          title: "Success",
          description: "Wallet added successfully!",
        });

        setWallets((prevWallets) => ({
          ...prevWallets,
          [walletChain]: [...prevWallets[walletChain], newWallet],
        }));

        setWalletName("");
        setWalletPK("");
        setWalletTarget("");
        setIsAddDialogOpen(false);
      }
    } catch (error) {
      console.error("Error adding wallet:", error);
      toast({
        title: "Error",
        description: "Failed to add wallet. Please try again.",
      });
    }
  };

  const handleEditClick = (wallet: Wallet) => {
    setEditingWallet(wallet);
    setWalletName(wallet.name);
    setWalletChain(wallet.chain);
    setWalletPK(wallet.pvt);
    setWalletTarget(wallet.target);
    setIsEditDialogOpen(true);
  };

  const handleUpdateWallet = async () => {
    if (!editingWallet) return;

    try {
      const updatedWallet = {
        ...editingWallet,
        name: walletName,
        chain: walletChain,
        pvt: walletPK,
        target: walletTarget,
      };

      const response = await axios.put(
        `${process.env.NEXT_PUBLIC_SERVER_URL}/api/wallets/${editingWallet.name}`,
        updatedWallet
      );

      if (response.status === 200) {
        toast({
          title: "Success",
          description: "Wallet updated successfully!",
        });

        setWallets((prevWallets) => ({
          ...prevWallets,
          [updatedWallet.chain]: prevWallets[updatedWallet.chain].map(
            (wallet) =>
              wallet.id === updatedWallet.id ? updatedWallet : wallet
          ),
        }));

        setIsEditDialogOpen(false);
      }
    } catch (error) {
      console.error("Error updating wallet:", error);
      toast({
        title: "Error",
        description: "Failed to update wallet. Please try again.",
      });
    }
  };

  const handleDeleteWallet = async () => {
    if (!editingWallet) return;

    try {
      const response = await axios.get(
        `${process.env.NEXT_PUBLIC_SERVER_URL}/api/wallets/delete/${editingWallet.name}`
      );

      if (response.status === 200) {
        toast({
          title: "Success",
          description: "Wallet deleted successfully!",
        });

        setWallets((prevWallets) => ({
          ...prevWallets,
          [editingWallet.chain]: prevWallets[editingWallet.chain].filter(
            (wallet) => wallet.id !== editingWallet.id
          ),
        }));

        setIsEditDialogOpen(false);
      }
    } catch (error) {
      console.error("Error deleting wallet:", error);
      toast({
        title: "Error",
        description: "Failed to delete wallet. Please try again.",
      });
    }
  };

  const handleToggleBot = async () => {
    const newStatus = !isBotRunning;

    try {
      const response = await axios.post(
        `${process.env.NEXT_PUBLIC_SERVER_URL}/api/status`,
        {
          isBotRunning: newStatus,
        }
      );

      if (response.status === 200) {
        setIsBotRunning(newStatus);
        toast({
          title: newStatus ? "Bot Started" : "Bot Stopped",
          description: `The bot has been successfully ${
            newStatus ? "started" : "stopped"
          }!`,
        });
      }
    } catch (error) {
      console.error("Error toggling bot:", error);
      toast({
        title: "Error",
        description: `Failed to ${
          newStatus ? "start" : "stop"
        } the bot. Please try again.`,
      });
    }
  };

  return (
    <>
      <ScrollArea className="max-h-[100vh]">
        <nav className="mt-8 h-full w-full mb-10">
          <ul className="flex flex-col items-start space-y-1 px-2">
            <li className="w-full">
              <p className="text-sm font-medium text-muted-foreground px-4 pb-2 max-w-[248px] truncate">
                Base Wallets
              </p>
              {wallets.base.map((wallet) => (
                <div className="w-full flex items-center pl-6" key={wallet.id}>
                  <Link className="w-full" href={`base?wallet=${wallet.name}`}>
                    <Button
                      variant="ghost"
                      className="w-full justify-start h-10 mb-1"
                    >
                      <p className="max-w-[200px] truncate">{wallet.name}</p>
                    </Button>
                  </Link>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="ml-2"
                    onClick={() => handleEditClick(wallet)}
                  >
                    <Pencil size={18} />
                  </Button>
                </div>
              ))}
            </li>
            {wallets.eth.length > 0 && (
              <li className="w-full">
                <p className="text-sm font-medium text-muted-foreground px-4 pb-2 max-w-[248px] truncate">
                  ETH Wallets
                </p>
                {wallets.eth.map((wallet) => (
                  <div
                    className="w-full flex items-center pl-6"
                    key={wallet.id}
                  >
                    <Link
                      className="w-full"
                      href={`base?wallet=${wallet.name}`}
                    >
                      <Button
                        variant="ghost"
                        className="w-full justify-start h-10 mb-1"
                      >
                        <p className="max-w-[200px] truncate">{wallet.name}</p>
                      </Button>
                    </Link>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="ml-2"
                      onClick={() => handleEditClick(wallet)}
                    >
                      <Pencil size={18} />
                    </Button>
                  </div>
                ))}
              </li>
            )}
            <li className="w-full">
            <p className="text-sm font-medium text-muted-foreground px-4 pb-2 max-w-[248px] truncate">
              Solana Wallets
            </p>
            {wallets.sol?.map((wallet) => (
              <div className="w-full flex items-center pl-6" key={wallet.id}>
                <Link className="w-full" href={`sol?wallet=${wallet.name}`}>
                  <Button variant="ghost" className="w-full justify-start h-10 mb-1">
                    <p className="max-w-[200px] truncate">{wallet.name}</p>
                  </Button>
                </Link>
                <Button
                  variant="ghost"
                  size="icon"
                  className="ml-2"
                  onClick={() => handleEditClick(wallet)}
                >
                  <Pencil size={18} />
                </Button>
              </div>
            ))}
          </li>

          </ul>
        </nav>
      </ScrollArea>

      <div className="absolute bottom-0 left-0 w-full p-4 ">
        <div className="flex justify-between space-x-2">
          <Link href="/all">
            <Button variant="outline" className="w-full justify-center h-10">
              <span className={cn(isOpen === false ? "" : "mr-4")}>
                <List size={18} />
              </span>
              <p
                className={cn(
                  "whitespace-nowrap",
                  isOpen === false ? "opacity-0 hidden" : "opacity-100"
                )}
              >
                All Transactions
              </p>
            </Button>
          </Link>
          <SettingsDialog />
        </div>
        <br />

        <div className="flex justify-between space-x-2">
          <TooltipProvider disableHoverableContent>
            <Tooltip delayDuration={100}>
              <TooltipTrigger asChild>
                <Dialog open={isAddDialogOpen}>
                  <DialogTrigger asChild>
                    <Button
                      variant="outline"
                      className="w-full justify-center h-10"
                      onClick={handleOpenAddDialog}
                    >
                      <span className={cn(isOpen === false ? "" : "mr-4")}>
                        <LogOut size={18} />
                      </span>
                      <p
                        className={cn(
                          "whitespace-nowrap",
                          isOpen === false ? "opacity-0 hidden" : "opacity-100"
                        )}
                      >
                        Add A Wallet
                      </p>
                    </Button>
                  </DialogTrigger>
                  <Dialog
                    open={isAddDialogOpen}
                    onOpenChange={(open) => setIsAddDialogOpen(open)}
                  >
                    <DialogContent className="text-white max-w-sm p-6 rounded-lg">
                      <DialogHeader>
                        <DialogTitle className="text-xl font-bold">
                          Add Wallet
                        </DialogTitle>
                      </DialogHeader>
                      <div className="space-y-4">
                        <div>
                          <label className="block mb-2 text-white">Chain</label>
                          <Select
                            onValueChange={(value) => setWalletChain(value as WalletChain)}
                          >
                            <SelectTrigger className="w-full text-white rounded">
                              <SelectValue placeholder="Base" />
                            </SelectTrigger>
                            <SelectContent className="text-white">
                              <SelectItem value="base">Base</SelectItem>
                              <SelectItem value="eth">Ethereum</SelectItem>
                              <SelectItem value="sol">Solana</SelectItem>
                            </SelectContent>
                          </Select>

                        </div>
                        <div>
                          <label className="block mb-2 text-white">
                            Wallet Name
                          </label>
                          <Input
                            type="text"
                            className="w-full text-white p-2 rounded"
                            placeholder="Name"
                            value={walletName}
                            onChange={(e) => setWalletName(e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="block mb-2 text-white">
                            Wallet PK
                          </label>
                          <Input
                            type="text"
                            className="w-full text-white p-2 rounded"
                            placeholder="Enter Wallet PK"
                            value={walletPK}
                            onChange={(e) => setWalletPK(e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="block mb-2 text-white">Target</label>
                          <Input
                            type="text"
                            className="w-full text-white p-2 rounded"
                            placeholder="Enter Target"
                            value={walletTarget}
                            onChange={(e) => setWalletTarget(e.target.value)}
                          />
                        </div>
                        <Button
                          variant="ghost"
                          className="w-full text-white dark:text-black bg-white"
                          onClick={handleAddWallet}
                        >
                          Save
                        </Button>
                      </div>
                    </DialogContent>
                  </Dialog>
                </Dialog>
              </TooltipTrigger>

              {isOpen === false && (
                <TooltipContent side="right">Add A Wallet</TooltipContent>
              )}
            </Tooltip>
          </TooltipProvider>

          <Button
            variant="outline"
            className="w-full justify-center h-10"
            onClick={handleToggleBot}
          >
            <span className={cn(isOpen === false ? "" : "mr-4")}>
              {isBotRunning ? <Square size={18} /> : <Play size={18} />}
            </span>
            <p
              className={cn(
                "whitespace-nowrap",
                isOpen === false ? "opacity-0 hidden" : "opacity-100"
              )}
            >
              {isBotRunning ? "Stop" : "Run"}
            </p>
          </Button>
        </div>

        <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
          <DialogContent className="text-white max-w-sm p-6 rounded-lg">
            <DialogHeader>
              <DialogTitle className="text-xl font-bold">Edit Wallet</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <label className="block mb-2 text-white">Chain</label>
                <Select
                  value={walletChain}
                  onValueChange={(value) => setWalletChain(value as WalletChain)}
                >
                  <SelectTrigger className="w-full text-white rounded">
                    <SelectValue placeholder="Base" />
                  </SelectTrigger>
                  <SelectContent className="text-white">
                    <SelectItem value="base">Base</SelectItem>
                    <SelectItem value="eth">Ethereum</SelectItem>
                    <SelectItem value="sol">Solana</SelectItem>
                  </SelectContent>
                </Select>

              </div>
              <div>
                <label className="block mb-2 text-white">Wallet Name</label>
                <Input
                  type="text"
                  className="w-full text-white p-2 rounded"
                  placeholder="Name"
                  value={walletName}
                  onChange={(e) => setWalletName(e.target.value)}
                />
              </div>
              <div>
                <label className="block mb-2 text-white">Wallet PK</label>
                <Input
                  type="text"
                  className="w-full text-white p-2 rounded"
                  placeholder="Enter Wallet PK"
                  value={walletPK}
                  onChange={(e) => setWalletPK(e.target.value)}
                />
              </div>
              <div>
                <label className="block mb-2 text-white">Target</label>
                <Input
                  type="text"
                  className="w-full text-white p-2 rounded"
                  placeholder="Enter Target"
                  value={walletTarget}
                  onChange={(e) => setWalletTarget(e.target.value)}
                />
              </div>
              <div className="flex justify-between space-x-2">
                <Button
                  variant="ghost"
                  className="w-full dark:text-black bg-white text-white"
                  onClick={handleUpdateWallet}
                >
                  Update
                </Button>
                <Button
                  variant="outline"
                  className="w-full text-red-500 border-red-500"
                  onClick={handleDeleteWallet}
                >
                  <Trash size={18} className="mr-2" />
                  Delete
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {/* Settings Dialog */}
    </>
  );
}

// Settings Dialog Component
function SettingsDialog() {
  const [isOpen, setIsOpen] = useState(false);
  const [rpcUrl1, setRpcUrl1] = useState("");
  const [rpcUrl2, setRpcUrl2] = useState("");
  const [email, setEmail] = useState("");
  const [discordWebhook, setDiscordWebhook] = useState("");

  const { toast } = useToast();

  const handleSaveSettings = async () => {
    try {
      const settings = {
        email,
        discordWebhook,
      };

      const response = await axios.post(
        `${process.env.NEXT_PUBLIC_SERVER_URL}/api/save-settings/settings`,
        settings
      );

      if (response.status === 200) {
        toast({
          title: "Success",
          description: "Settings saved successfully!",
        });
        setIsOpen(false);
      }
    } catch (error) {
      console.error("Error saving settings:", error);
      toast({
        title: "Error",
        description: "Failed to save settings. Please try again.",
      });
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="w-full justify-center h-10">
          <Settings size={18} />
        </Button>
      </DialogTrigger>
      <DialogContent className="text-white max-w-sm p-6 rounded-lg">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold">Settings</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          
          <div>
            <label className="block mb-2 text-white">Email</label>
            <Input
              type="email"
              className="w-full text-white p-2 rounded"
              placeholder="Enter Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <label className="block mb-2 text-white">Discord Webhook</label>
            <Input
              type="text"
              className="w-full text-white p-2 rounded"
              placeholder="Enter Discord Webhook"
              value={discordWebhook}
              onChange={(e) => setDiscordWebhook(e.target.value)}
            />
          </div>
          <Button
            variant="ghost"
            className="w-full text-white dark:text-black bg-white"
            onClick={handleSaveSettings}
          >
            Save Settings
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
