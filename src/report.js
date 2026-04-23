/**
 * Report generation: format analysis results as readable markdown/console output.
 */

import { formatEther } from 'viem'

export function formatTimestamp(unixSeconds) {
    return new Date(Number(unixSeconds) * 1000).toISOString().replace('T', ' ').slice(0, 19)
}

export function formatAddressProfile(profile) {
    const lines = []
    const { address, balanceFormatted, nonce, classification, firstTx, lastTx, creator, ageDays } = profile

    lines.push(`\n=== Profile of ${address} ===`)
    lines.push(`Balance:          ${balanceFormatted} ETH`)
    lines.push(`Nonce:            ${nonce}`)

    // Classification
    if (classification.type === 'EOA') {
        lines.push(`Type:             EOA`)
    } else if (classification.type === 'EOA_DELEGATED') {
        lines.push(`Type:             EOA (EIP-7702 delegated)`)
        lines.push(`Delegate:         ${classification.details.delegate}`)
    } else {
        lines.push(`Type:             Contract (${classification.details.sizeBytes} bytes)`)
    }

    // Suspicious activity flag
    if (nonce > 10000 && classification.type === 'EOA') {
        lines.push(`⚠️  High-volume EOA: ${nonce} txs on a bare address — likely automated bot`)
    }

    // First / last activity
    if (firstTx) {
        lines.push(`First tx:         ${firstTx.hash}`)
        lines.push(`                  at ${formatTimestamp(firstTx.timeStamp)}`)
    }
    if (lastTx) {
        lines.push(`Last tx:          ${lastTx.hash}`)
        lines.push(`                  at ${formatTimestamp(lastTx.timeStamp)}`)
    }
    if (ageDays !== null) {
        lines.push(`Active for:       ${ageDays} days`)
    }

    // Creator (for contracts)
    if (creator) {
        lines.push(`Creator:          ${creator.contractCreator}`)
        lines.push(`Deploy tx:        ${creator.txHash}`)
    }

    return lines.join('\n')
}

export function formatFleetReport(fleet) {
    const lines = []
    lines.push(`\n=== Fleet Discovery: ${fleet.contractAddress} ===`)
    lines.push(`Scanned transactions: ${fleet.totalCalls}`)
    lines.push(`Unique callers:       ${fleet.uniqueCallersCount}`)
    if (fleet.commonPrefix) {
        lines.push(`Common prefix:        ${fleet.commonPrefix}* (vanity pattern — single operator)`)
    }

    lines.push(`\nTop 10 most active callers:`)
    for (const caller of fleet.callers.slice(0, 10)) {
        const firstSeen = formatTimestamp(caller.firstSeen)
        lines.push(`  ${caller.address}  calls=${caller.count}  first=${firstSeen}`)
    }

    return lines.join('\n')
}