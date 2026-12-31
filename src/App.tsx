import { lazy, Suspense } from 'react'
import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { Shell } from './components/Shell'
import { useStore } from './store/useStore'
import { homeOf, useIdentity } from './store/useIdentity'
import { IdentityPage } from './pages/Identity'
import { Welcome } from './pages/Onboarding'
import { Home, Notifications } from './pages/Home'
import { Favorites, MapPage, MapSearch, StationDetail } from './pages/MapPages'
import { ChooseStation, ConfirmReturn, Guide, PkgInfo, PointsCredited, ReturnSuccess, ScanCamera } from './pages/ScanFlow'
import { CouponDetail, Coupons, PointsLedger, RedeemConfirm, RedeemSuccess, RewardDetail, Rewards, Rules, Tiers } from './pages/Rewards'
import { Appeal, PackageDetail, Packages, PackageTracking } from './pages/Packages'
import { ChallengeDetail, Community, Invite, Leaderboard, Team } from './pages/Community'

const Partners = lazy(() => import('./pages/Partners').then((module) => ({ default: module.Partners })))
const PartnerDetail = lazy(() => import('./pages/Partners').then((module) => ({ default: module.PartnerDetail })))
const Impact = lazy(() => import('./pages/Impact').then((module) => ({ default: module.Impact })))
const PlatformImpact = lazy(() => import('./pages/Impact').then((module) => ({ default: module.PlatformImpact })))
const Method = lazy(() => import('./pages/Impact').then((module) => ({ default: module.Method })))
const DepositManagement = lazy(() => import('./pages/DepositCredit').then((module) => ({ default: module.DepositManagement })))
const NewDepositOrder = lazy(() => import('./pages/DepositCredit').then((module) => ({ default: module.NewDepositOrder })))
const CreditRecord = lazy(() => import('./pages/DepositCredit').then((module) => ({ default: module.CreditRecord })))
const Profile = lazy(() => import('./pages/Profile').then((module) => ({ default: module.Profile })))
const EditProfile = lazy(() => import('./pages/Profile').then((module) => ({ default: module.EditProfile })))
const Achievements = lazy(() => import('./pages/Profile').then((module) => ({ default: module.Achievements })))
const History = lazy(() => import('./pages/Profile').then((module) => ({ default: module.History })))
const Support = lazy(() => import('./pages/Profile').then((module) => ({ default: module.Support })))
const Settings = lazy(() => import('./pages/Profile').then((module) => ({ default: module.Settings })))
const DemoConsole = lazy(() => import('./pages/Profile').then((module) => ({ default: module.DemoConsole })))
const Ops = lazy(() => import('./pages/Ops').then((module) => ({ default: module.Ops })))
const Biz = lazy(() => import('./pages/Biz').then((module) => ({ default: module.Biz })))

/** 还没选身份时，任何地址都先从开场引导开始（引导看完到身份选择页）。 */
function RequireIdentity() {
  const identity = useIdentity((s) => s.identity)
  return identity ? <Outlet /> : <Navigate to="/welcome" replace />
}

/** 消费者端页面只对消费者身份开放；商家和快递公司会被送回各自的首页。 */
function RequireConsumer() {
  const identity = useIdentity((s) => s.identity)
  return identity && identity !== 'consumer' ? <Navigate to={homeOf(identity)} replace /> : <Outlet />
}

function RequireOnboarded() {
  const onboarded = useStore((s) => s.onboarded)
  return onboarded ? <Outlet /> : <Navigate to="/welcome" replace />
}

export default function App() {
  return (
    <Routes>
      <Route element={<Shell />}>
        {/* 打开 App 的顺序（用户点名）：开场引导 → 选择身份 → 对应身份的主页 */}
        <Route path="/welcome" element={<Welcome />} />
        <Route path="/identity" element={<IdentityPage />} />
        <Route element={<RequireIdentity />}>
          {/* 续途 B 端：商家端 / 快递公司端，各 4 个底部 Tab */}
          <Route path="/biz/:role?/:tab?" element={<Suspense fallback={<div className="h-full bg-paper" />}><Biz /></Suspense>} />

          {/* 运营工作台（较早的一版，菜单里没有入口） */}
          <Route path="/ops" element={<Suspense fallback={<div className="h-full bg-paper" />}><Ops /></Suspense>} />

          <Route element={<RequireConsumer />}>
            <Route element={<RequireOnboarded />}>
              <Route path="/" element={<Home />} />
              <Route path="/notifications" element={<Notifications />} />

              <Route path="/map" element={<MapPage />} />
              <Route path="/map/search" element={<MapSearch />} />
              <Route path="/station/:id" element={<StationDetail />} />
              <Route path="/favorites" element={<Favorites />} />

              <Route path="/scan" element={<ScanCamera />} />
              <Route path="/scan/:id/info" element={<PkgInfo />} />
              <Route path="/scan/:id/guide" element={<Guide />} />
              <Route path="/scan/:id/station" element={<ChooseStation />} />
              <Route path="/scan/:id/confirm/:sid" element={<ConfirmReturn />} />
              <Route path="/scan/:id/success" element={<ReturnSuccess />} />
              <Route path="/scan/:id/points" element={<PointsCredited />} />

              <Route path="/rewards" element={<Rewards />} />
              <Route path="/rewards/:id" element={<RewardDetail />} />
              <Route path="/rewards/:id/confirm" element={<RedeemConfirm />} />
              <Route path="/redeemed/:cid" element={<RedeemSuccess />} />
              <Route path="/coupons" element={<Coupons />} />
              <Route path="/coupons/:cid" element={<CouponDetail />} />
              <Route path="/points" element={<PointsLedger />} />
              <Route path="/tiers" element={<Tiers />} />
              <Route path="/rules" element={<Rules />} />

              <Route path="/impact" element={<Suspense fallback={<div className="h-full bg-paper" />}><Impact /></Suspense>} />
              <Route path="/impact/platform" element={<Suspense fallback={<div className="h-full bg-paper" />}><PlatformImpact /></Suspense>} />
              <Route path="/impact/method" element={<Suspense fallback={<div className="h-full bg-paper" />}><Method /></Suspense>} />

              <Route path="/partners" element={<Suspense fallback={<div className="h-full bg-paper" />}><Partners /></Suspense>} />
              <Route path="/partners/:id" element={<Suspense fallback={<div className="h-full bg-paper" />}><PartnerDetail /></Suspense>} />

              <Route path="/packages" element={<Packages />} />
              <Route path="/packages/:id" element={<PackageDetail />} />
              <Route path="/packages/:id/tracking" element={<PackageTracking />} />
              <Route path="/packages/:id/appeal" element={<Appeal />} />

              <Route path="/deposit" element={<Suspense fallback={<div className="h-full bg-paper" />}><DepositManagement /></Suspense>} />
              <Route path="/deposit/new" element={<Suspense fallback={<div className="h-full bg-paper" />}><NewDepositOrder /></Suspense>} />
              <Route path="/credit" element={<Suspense fallback={<div className="h-full bg-paper" />}><CreditRecord /></Suspense>} />

              <Route path="/community" element={<Community />} />
              <Route path="/challenge/:id" element={<ChallengeDetail />} />
              <Route path="/leaderboard" element={<Leaderboard />} />
              <Route path="/invite" element={<Invite />} />
              <Route path="/team" element={<Team />} />

              <Route path="/profile" element={<Suspense fallback={<div className="h-full bg-paper" />}><Profile /></Suspense>} />
              <Route path="/profile/edit" element={<Suspense fallback={<div className="h-full bg-paper" />}><EditProfile /></Suspense>} />
              <Route path="/achievements" element={<Suspense fallback={<div className="h-full bg-paper" />}><Achievements /></Suspense>} />
              <Route path="/history" element={<Suspense fallback={<div className="h-full bg-paper" />}><History /></Suspense>} />
              <Route path="/support" element={<Suspense fallback={<div className="h-full bg-paper" />}><Support /></Suspense>} />
              <Route path="/settings" element={<Suspense fallback={<div className="h-full bg-paper" />}><Settings /></Suspense>} />
              <Route path="/demo" element={<Suspense fallback={<div className="h-full bg-paper" />}><DemoConsole /></Suspense>} />
            </Route>
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
