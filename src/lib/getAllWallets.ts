import axios from "axios";

export const getAllWallets = async () => {
  try {
    const response = await axios.get(
      `${process.env.NEXT_PUBLIC_BACKEND_BASE_ENDPOINT}/wallets`
    );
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
