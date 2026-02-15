"use client";
import { useState, useEffect } from "react";
import { useTheme } from "next-themes";

import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import axios from "axios";

export default function Component() {
  const [email, setEmail] = useState("contact@udayps.com");
  const [password, setPassword] = useState("testing123");
  const { setTheme, theme } = useTheme();

  setTheme("dark");
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    // console.log("Logging in with email:", email, "and password:", password);
    try {
      const response = await axios.post(
        `${process.env.NEXT_PUBLIC_SERVER_URL}/api/login`,
        {
          email,
          password,
        }
      );

      if (response.status === 200) {
        window.location.href = "/dashboard";
        localStorage.setItem("verified", "true");
        // Redirect to dashboard or other protected page
        // router.push("/dashboard");
      } else {
        alert("Invalid email or password.");
      }
    } catch (error) {
      console.error("Error logging in:", error);
      alert("An error occurred. Please try again.");
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center">
      <Card className="mx-auto max-w-sm">
        <CardHeader className="space-y-1">
          <CardTitle className="text-2xl font-bold">Login</CardTitle>
          <CardDescription>
            Enter your email and password to login to your account
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="m@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <Button type="submit" className="w-full">
              Login
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
