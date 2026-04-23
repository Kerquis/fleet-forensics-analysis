// Address analysis: gather on-chain profile and metadata for a single address.

import { formatEther } from 'viem'
import { fetchTxList, fetchInternalTxs, findCreator, classifyAddress, sleep } from './utils.js'

/*
 * Analyze a single address: balance, activity, first/last tx, creator info.
 * Returns a structured object for reporting.
 */
export async function analyzeAddress(client, address) {
    // Parallel RPC calls
    const [balance, nonce, code] = await Promise.all([
        client.getBalance({ address }),
        client.getTransactionCount({ address }),
        client.getBytecode({ address }),
    ])

    // Etherscan calls
    const firstTxs = await fetchTxList(address, 'asc', 1)
    await sleep(350)

    const lastTxs = await fetchTxList(address, 'desc', 1)
    await sleep(350)

    const firstInternal = await fetchInternalTxs(address, 'asc', 1)
    await sleep(350)

    const classification = classifyAddress(code)
    const firstTx = firstTxs[0] || null
    const lastTx = lastTxs[0] || null

    // Creator info (only relevant for contracts)
    let creator = null
    if (classification.type === 'CONTRACT') {
        creator = await findCreator(address)
    }

    // Compute activity age
    let ageDays = null
    if (firstTx && lastTx) {
        const seconds = Number(lastTx.timeStamp) - Number(firstTx.timeStamp)
        ageDays = Math.floor(seconds / 86400)
    }

    return {
        address,
        balance,
        balanceFormatted: formatEther(balance),
        nonce,
        classification,
        firstTx,
        lastTx,
        firstInternalTx: firstInternal[0] || null,
        creator,
        ageDays,
    }
}