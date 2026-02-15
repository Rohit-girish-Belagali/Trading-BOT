function executeSwap({ tokenIn, tokenOut, amountIn, privateKey }) {
  const requestBody = JSON.stringify({
    tokenIn: tokenIn,
    tokenOut: tokenOut,
    amountIn: amountIn,
    privateKey: privateKey,
  });

  const requestOptions = {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: requestBody,
    redirect: "follow",
  };

  return fetch(process.env.AWS_URL, requestOptions)
    .then((response) => response.json())
    .catch((error) => console.error(error));
}

module.exports = { executeSwap };