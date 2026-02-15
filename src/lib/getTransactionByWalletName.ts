import axios from "axios";

export const getTransactionByWalletName = async (walletname: any) => {
  try {
    const response = await axios.get(
      `${process.env.NEXT_PUBLIC_BACKEND_BASE_ENDPOINT}/transactions/wallet/${walletname}`
    );
    console.log(response);
    if (response) {
      return response.data;
    } else {
      throw new Error(`Failed to fetch transactions: ${response.statusText}`);
    }
  } catch (error) {
    console.error("Error fetching transactions:", error);
    throw error;
  }
};
