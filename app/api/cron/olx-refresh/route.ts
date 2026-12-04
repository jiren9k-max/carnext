import { NextResponse, type NextRequest } from "next/server"
import { revalidateTag } from "next/cache"
import { ADMIN_COOKIE, isAdminToken } from "@/lib/admin-auth"
import { fetchLiveAndRemember, getCarsSnapshot, OLX_LIST_TAG } from "@/lib/olx"

// Scheduled refresh of the car list from OLX (cron on the VPS, GitHub Actions, Vercel Cron).
// Public on purpose so schedulers need no secret — but it refreshes at most once per
// MIN_AGE, so calling it repeatedly cannot flood OLX. A logged-in admin can force it.
const MIN_AGE_MS = 45 * 60 * 1000

export const dynamic = "force-dynamic"
export const maxDuration = 60

export async function GET(request: NextRequest) {
  const force = isAdminToken(request.cookies.get(ADMIN_COOKIE)?.value)

  const before = await getCarsSnapshot().catch(() => null)
  const age = before ? Date.now() - before.fetchedAt : Infinity
  if (before && age < MIN_AGE_MS && !force) {
    return NextResponse.json({ refreshed: false, reason: "fresh", cars: before.cars.length, ageMinutes: Math.round(age / 60000) })
  }

  // 1. Fetch from OLX first. If that fails, change nothing: the site keeps its current list.
  try {
    await fetchLiveAndRemember()
  } catch (err) {
    console.error("OLX refresh failed:", err)
    return NextResponse.json({ refreshed: false, reason: "olx-unavailable", cars: before?.cars.length ?? null }, { status: 502 })
  }

  // 2. Swap in the new list. Only the list is expired (car details stay cached), and the
  //    pages built from it are invalidated through the same tag — so rebuilding them costs
  //    no extra OLX requests. If the re-read fails, the list fetched above is used.
  revalidateTag(OLX_LIST_TAG, { expire: 0 })
  const after = await getCarsSnapshot()

  return NextResponse.json({
    refreshed: true,
    cars: after.cars.length,
    before: before?.cars.length ?? null,
    fetchedAt: new Date(after.fetchedAt).toISOString(),
  })
}
