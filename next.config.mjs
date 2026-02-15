/** @type {import('next').NextConfig} */
const nextConfig = {
    env: {
      NEXT_PUBLIC_API_BASE_URL: process.env.NEXT_PUBLIC_SERVER_URL,
      // Add more environment variables here as needed
    },
  };
  
  export default nextConfig;
  