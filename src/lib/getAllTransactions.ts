import axios from "axios";

export const getAllTransactions = async () => {
  try {
    const response = await axios.get(
      `${process.env.NEXT_PUBLIC_SERVER_URL}/api/transactions`
    );
    console.log(response);
    if (response) {
      return response.data;
    } else {
      throw new Error(`Failed to fetch wallets: ${response.statusText}`);
    }
  } catch (error) {
    console.error("Error fetching wallets:", error);
    throw error;
  }
};
