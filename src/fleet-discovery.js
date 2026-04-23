/**
 * Fleet discovery: find all EOAs that interact with a given contract.
 * For address-poisoning operations, callers of the batcher contract reveal
 * the complete operational fleet.
 */

import { fetchTxList } from './utils.js'

/**
 * Find all unique callers of a contract.
 * @param {string} contractAddress - target contract (e.g., batcher)
 * @param {number} maxTxs - how many transactions to scan (Etherscan max: 10000 per request)
 * @returns {Object} { totalCalls, uniqueCallers: Set, firstSeen, lastSeen }
 */
export async function discoverFleet(contractAddress, maxTxs = 10000) {
    const txs = await fetchTxList(contractAddress, 'desc', maxTxs)

    // Set automatically deduplicates
    const uniqueCallers = new Set()
    const callerStats = new Map() // address → { count, firstSeen, lastSeen }

    for (const tx of txs) {
        // Skip if this address is the "to" (we only want incoming calls)
        if (tx.to.toLowerCase() !== contractAddress.toLowerCase()) continue

        const caller = tx.from.toLowerCase()
        uniqueCallers.add(caller)

        const timestamp = Number(tx.timeStamp)
        if (!callerStats.has(caller)) {
            callerStats.set(caller, {
                count: 1,
                firstSeen: timestamp,
                lastSeen: timestamp,
            })
        } else {
            const stats = callerStats.get(caller)
            stats.count += 1
            stats.firstSeen = Math.min(stats.firstSeen, timestamp)
            stats.lastSeen = Math.max(stats.lastSeen, timestamp)
        }
    }

    // Convert Map to sorted array (most active first)
    const sortedCallers = [...callerStats.entries()]
        .map(([address, stats]) => ({ address, ...stats }))
        .sort((a, b) => b.count - a.count)

    return {
        contractAddress,
        totalCalls: txs.length,
        uniqueCallersCount: uniqueCallers.size,
        callers: sortedCallers,
        // Heuristic: detect shared prefix pattern (e.g., "0xbad...")
        commonPrefix: detectCommonPrefix(sortedCallers.map((c) => c.address)),
    }
}

/**
 * Detect a shared vanity prefix in a list of addresses.
 * Returns the longest common prefix with at least 5 hex chars.
 */
function detectCommonPrefix(addresses) {
    if (addresses.length < 2) return null

    let prefix = addresses[0]
    for (const addr of addresses.slice(1)) {
        let i = 0
        while (i < prefix.length && i < addr.length && prefix[i] === addr[i]) {
            i++
        }
        prefix = prefix.slice(0, i)
        if (prefix.length < 6) return null // 0x + 4 chars minimum
    }

    return prefix.length >= 6 ? prefix : null
}