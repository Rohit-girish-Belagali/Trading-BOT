"use client";
import PlaceholderContent from "@/components/demo/placeholder-content";
import React, { useEffect, useState, useRef, useCallback } from "react";
import { useToast } from "@/components/ui/use-toast";
import { Toaster } from "@/components/ui/toaster";

const All = () => {
  const { toast } = useToast();
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);
  const previousUrlRef = useRef<string | null>(null);
  
  const fetchData = useCallback(async () => {
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_SERVER_URL}/api/transactions/stream`);
      const newData = await response.json();
      console.log("Transactions loaded:", newData);
      setData(newData);
      setLoading(false);
      setError(null);
    } catch (error) {
      console.error("Error fetching transactions:", error);
      setError("Error fetching transactions");
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (Notification.permission !== "granted") {
      Notification.requestPermission();
    }

    fetchData();
    setupEventSource();

    const intervalId = setInterval(() => {
      const currentUrl = window.location.href;
      if (previousUrlRef.current !== currentUrl) {
        previousUrlRef.current = currentUrl;
        fetchData();
      }
    }, 250);

    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
      }
      clearInterval(intervalId);
    };
  }, [fetchData]);

  const setupEventSource = () => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
    }

    const es = new EventSource(`${process.env.NEXT_PUBLIC_SERVER_URL}/api/transactions/subscribe`);

    es.onopen = () => {
      console.log("SSE connection opened");
      setError(null);
    };

    es.addEventListener("transaction-updated", (event) => {
      console.log("Custom event received:", event.data);
      fetchData();
    });

    es.addEventListener("notification", (event) => {
      const data = JSON.parse(event.data);
      toast({
        title: data.title,
        description: data.body,
      });

      // Send a Chrome notification
      if (Notification.permission === "granted" && data.type != "toast") {
        new Notification(data.title, {
          body: data.body,
          icon: "/path-to-your-icon.png", // Optional: Add an icon for the notification
        });
      }
    });

    es.onerror = (event) => {
      // console.error("SSE error occurred:", event);
      // setError("Error receiving transactions");
      // es.close();
      // eventSourceRef.current = null;
      // setTimeout(setupEventSource, 5000);
    };

    eventSourceRef.current = es;
  };

  const filteredData = (() => {
    const params = new URLSearchParams(window.location.search);
    const wallet = params.get("wallet");
    const filtered = wallet
      ? data.filter((transaction) => transaction.wallet_name === wallet)
      : data;

    // Reverse the array to show latest to oldest
    const reversedData = filtered.reverse();

    // Re-index the data with new sno
    const indexedData = reversedData.map((transaction, index) => ({
      ...transaction,
      sno: reversedData.length - index,
    }));

    return indexedData;
  })();

  if (loading) return <p>Loading...</p>;
  if (error) return <p>Error: {error}</p>;

  return (
    <div>
      <Toaster />
      {filteredData.length > 0 ? (
        <PlaceholderContent data={filteredData} />
      ) : (
        <p>No transactions yet.</p>
      )}
    </div>
  );
};

export default All;
