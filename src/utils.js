/**
 * Utility functions for on-chain forensics.
 * - Etherscan API wrapper
 * - Address classifier (EOA / Contract / EIP-7702 delegated)
 */

const ETHERSCAN_BASE = 'https://api.etherscan.io/v2/api'
const CHAIN_ID = 1 // Ethereum mainnet

/**
 * Generic Etherscan API request builder.
 * Handles URL construction, error responses, rate limits.
 */
async function etherscanRequest(params) {
    const url = new URL(ETHERSCAN_BASE)
    url.searchParams.append('chainid', String(CHAIN_ID))
    url.searchParams.append('apikey', process.env.ETHERSCAN_API_KEY)
    for (const [key, value] of Object.entries(params)) {
        url.searchParams.append(key, String(value))
    }

    const response = await fetch(url)
    const data = await response.json()

    // Etherscan signals empty results via status "0" with specific messages
    if (data.status === '0' && data.message !== 'No transactions found') {
        throw new Error(`Etherscan API error: ${data.message} — ${data.result}`)
    }

    return data.result
}

/**
 * Fetch external transactions for an address.
 * @param {string} address - 0x...
 * @param {'asc'|'desc'} sort - chronological order
 * @param {number} limit - max results (Etherscan caps at 10000)
 */
export async function fetchTxList(address, sort = 'desc', limit = 100) {
    const result = await etherscanRequest({
        module: 'account',
        action: 'txlist',
        address,
        startblock: 0,
        endblock: 99999999,
        page: 1,
        offset: limit,
        sort,
    })
    return Array.isArray(result) ? result : []
}

/**
 * Fetch internal transactions (contract-to-contract calls).
 * Useful when contract creation happened via a factory.
 */
export async function fetchInternalTxs(address, sort = 'asc', limit = 100) {
    const result = await etherscanRequest({
        module: 'account',
        action: 'txlistinternal',
        address,
        startblock: 0,
        endblock: 99999999,
        page: 1,
        offset: limit,
        sort,
    })
    return Array.isArray(result) ? result : []
}

/**
 * Find the creator of a contract (EOA that deployed it).
 * Returns null if unknown (e.g., deployed via factory).
 */
export async function findCreator(address) {
    const result = await etherscanRequest({
        module: 'contract',
        action: 'getcontractcreation',
        contractaddresses: address,
    })
    return Array.isArray(result) && result.length > 0 ? result[0] : null
}

/**
 * Classify address based on its bytecode.
 * Handles three cases: pure EOA, contract, EOA with EIP-7702 delegation.
 */
export function classifyAddress(code) {
    // viem returns undefined for addresses with empty bytecode
    if (!code || code === '0x') {
        return { type: 'EOA', details: null }
    }

    // EIP-7702 delegation marker: 0xef0100 + 20-byte delegate address
    if (code.startsWith('0xef0100') && code.length === 48) {
        const delegate = '0x' + code.slice(8)
        return { type: 'EOA_DELEGATED', details: { delegate } }
    }

    // Regular contract
    const sizeBytes = (code.length - 2) / 2
    return { type: 'CONTRACT', details: { sizeBytes } }
}

/**
 * Small helper: sleep for throttling Etherscan requests.
 * Free tier allows 5 req/sec, so 250ms between calls is safe.
 */
export function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms))
}