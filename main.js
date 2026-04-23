/**
 * Fleet-Forensics-Analysis — automated analysis of an address-poisoning operation.
 *
 * Starting from one suspicious transaction, this script reconstructs
 * the operational infrastructure: funder, worker fleet, batcher contract.
 */

import 'dotenv/config'
import { createPublicClient, http } from 'viem'
import { mainnet } from 'viem/chains'

import { analyzeAddress } from './src/analyzer.js'
import { discoverFleet } from './src/fleet-discovery.js'
import { formatAddressProfile, formatFleetReport } from './src/report.js'
import { sleep } from './src/utils.js'

// Known infrastructure addresses from the initial investigation
const TARGETS = {
    scammer: '0xbad000006db10503589262b55d09bb7b3c5e1472',
    funder: '0xbad000045c8f45f53216a160c14105346fa4b1ee',
    batcher: '0xbbbbb048b1a85ca221058c45525095b6a68bbbbb',
}

async function main() {
    // Setup RPC client
    const client = createPublicClient({
        chain: mainnet,
        transport: http(process.env.RPC_URL),
    })

    console.log('╔══════════════════════════════════════════════════════╗')
    console.log('║   Address Poisoning Fleet Forensics                  ║')
    console.log('║   Target: 0xbad* operation (Ethereum mainnet)        ║')
    console.log('╚══════════════════════════════════════════════════════╝')

    // Step 1: profile known actors
    console.log('\n[1/2] Profiling known infrastructure actors...')

    const profiles = {}
    for (const [role, address] of Object.entries(TARGETS)) {
        console.log(`  → Analyzing ${role.toUpperCase()}: ${address}`)
        profiles[role] = await analyzeAddress(client, address)
        await sleep(500) // avoid hitting Etherscan rate limits
    }

    console.log('\n──────── ACTOR PROFILES ────────')
    for (const [role, profile] of Object.entries(profiles)) {
        console.log(`\n[Role: ${role.toUpperCase()}]`)
        console.log(formatAddressProfile(profile))
    }

    // Step 2: discover the full fleet via batcher callers
    console.log('\n\n[2/2] Discovering operational fleet via batcher callers...')
    const fleet = await discoverFleet(TARGETS.batcher, 10000)
    console.log(formatFleetReport(fleet))

    // Summary
    console.log('\n\n╔══════════════════════════════════════════════════════╗')
    console.log('║                 INVESTIGATION SUMMARY                ║')
    console.log('╚══════════════════════════════════════════════════════╝')
    console.log(`Fleet size:           ${fleet.uniqueCallersCount} EOAs`)
    console.log(`Common prefix:        ${fleet.commonPrefix || 'none detected'}`)
    console.log(`Batcher total calls:  ${fleet.totalCalls}`)
    console.log(`Primary worker nonce: ${profiles.scammer.nonce} (txs signed)`)
    console.log(`Worker balance:       ${profiles.scammer.balanceFormatted} ETH`)
    console.log(`\nOperation age:        ${profiles.scammer.ageDays} days`)
    console.log(`Estimated victims:    ~${estimateVictims(fleet, profiles.scammer)}`)
}

function estimateVictims(fleet, workerProfile) {
    // Rough heuristic: fleet_size × avg_nonce × ~15 victims per batch call
    const avgTxPerWorker = workerProfile.nonce
    const avgVictimsPerTx = 15
    const estimate = fleet.uniqueCallersCount * avgTxPerWorker * avgVictimsPerTx
    return estimate.toLocaleString('en-US')
}

main().catch((error) => {
    console.error('\n❌ Investigation failed:', error.message)
    process.exit(1)
})