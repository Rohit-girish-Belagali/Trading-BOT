"use client";
import PlaceholderContent from "@/components/demo/placeholder-content";
import React, { useEffect, useState, useRef, useCallback } from "react";

const All = () => {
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

    es.onmessage = () => {
      console.log("SSE message received, refreshing data");
      fetchData();
    };

    es.onerror = (event) => {
      console.error("SSE error occurred:", event);
      setError("Error receiving transactions");
      es.close();
      eventSourceRef.current = null;
      setTimeout(setupEventSource, 5000);
    };

    eventSourceRef.current = es;
  };

  const filteredData = (() => {
    const params = new URLSearchParams(window.location.search);
    const wallet = params.get("wallet");
    return wallet
      ? data.filter((transaction) => transaction.wallet_name === wallet)
      : data;
  })();

  if (loading) return <p>Loading...</p>;
  if (error) return <p>Error: {error}</p>;

  return (
    <div>
      {filteredData.length > 0 ? (
        <PlaceholderContent data={filteredData} />
      ) : (
        <p>No transactions yet.</p>
      )}
    </div>
  );
};

export default All;
