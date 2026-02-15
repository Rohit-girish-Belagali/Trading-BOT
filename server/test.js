const fs = require('fs');

async function fetchCoin(ads) {
  try {
    const response = await fetch(`https://base.blockscout.com/api/v2/search?q=${ads}`);
    const data = await response.json();
    
    if (!data || !data.items || data.items.length === 0) {
      console.log('No data found for the provided address');
      return;
    }

    let coins = JSON.parse(fs.readFileSync('./db/coins.json', 'utf-8'));

    const existingCoin = coins.find(coin => coin.address.toLowerCase() === data.items[0].address.toLowerCase());

    if (!existingCoin) {
      const coin = {
        symbol: data.items[0].symbol,
        address: data.items[0].address,
      };

      if (data.items[0].icon_url) {
        coin.icon = data.items[0].icon_url;
      }

      coins.push(coin);
      fs.writeFileSync('./db/coins.json', JSON.stringify(coins, null, 2));
      console.log(`Coin ${coin.symbol} with address ${coin.address} added successfully.`);
      return coin;
    } else {
      console.log(`Coin with address ${data.items[0].address} already exists.`);
    }
  } catch (err) {
    console.log('Error fetching data:', err);
  }
}

// ['0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', '0x50c5725949A6F0c72E6C4a641F24049A917DB0Cb', '0x3055913c90Fcc1A6CE9a358911721eEb942013A1', '0xB1a03EdA10342529bBF8EB700a06C60441fEf25d', '0x9e81F6495BA29a6B4D48bDdD042C0598fA8abc9F', '0x31b28012f61fc3600e1c076bafc9fd997fb2da90', '0x4cf3f6a5d0b9ce2dbeb4571a808e486ee5e4a963', '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee', '0x4200000000000000000000000000000000000006']
// .forEach(coin => fetchCoin(coin));

async function fetchCoinSymbol(tokenAddress) {
  const coins = JSON.parse(fs.readFileSync('./db/coins.json', 'utf8'));
  let coin = coins.find(coin => coin.address.toLowerCase() === tokenAddress.toLowerCase());
  return coin ? coin.symbol : tokenAddress;
}

(async()=>{

  let data = await fetchCoinSymbol('0x532f27101965dd16442e59d40670faf5ebb142e4');
  console.log(data);
  

})()