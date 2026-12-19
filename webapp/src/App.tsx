// App shell: who has come, onboarding, the routes (05-design §5) and what lies above every screen.
import { QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Redirect, Route, Router, Switch } from "wouter";
import { useHashLocation } from "wouter/use-hash-location";
import { blocked } from "./api/client";
import { queryClient, useMe } from "./api/queries";
import { Button } from "./components/Button";
import { Dialog } from "./components/Dialog";
import { OfflineBanner } from "./components/OfflineBanner";
import { Bone, Empty, Failed, GridSkeleton, Late } from "./components/States";
import { TabBar } from "./components/TabBar";
import { Toast } from "./components/Toast";
import { closeApp, openTelegramLink, tg } from "./lib/telegram";
import { Admin } from "./screens/admin/Admin";
import { Cart } from "./screens/Cart";
import { Catalog } from "./screens/Catalog";
import { Checkout } from "./screens/Checkout";
import { Favorites } from "./screens/Favorites";
import { Home } from "./screens/Home";
import { Mia } from "./screens/Mia";
import { Onboarding } from "./screens/Onboarding";
import { Order } from "./screens/Order";
import { OrderOk } from "./screens/OrderOk";
import { Orders } from "./screens/Orders";
import { Pay } from "./screens/Pay";
import { Product } from "./screens/Product";
import { About, Profile } from "./screens/Profile";
import { Search } from "./screens/Search";
import { setLang, useT } from "./texts";

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Gate />
      <OfflineBanner />
      <Dialog />
      <Toast />
    </QueryClientProvider>
  );
}

function Gate() {
  const t = useT();
  const stop = blocked.use();
  const me = useMe();
  const [passed, setPassed] = useState(false);
  const lang = me.data?.lang;
  useEffect(() => {
    if (lang) setLang(lang);
  }, [lang]);

  if (stop?.code === "demo_full") {
    return (
      <Stop title={t("err.demo_full")}>
        {stop.developer && <Button onClick={() => openTelegramLink(`https://t.me/${stop.developer}`)}>{t("profile.dev.write")}</Button>}
      </Stop>
    );
  }
  if (stop) return <Stop title={t("err.session")}>{tg && <Button onClick={closeApp}>{t("err.close")}</Button>}</Stop>;
  if (me.data) return me.data.onboarded || passed ? <Screens /> : <Onboarding onDone={() => setPassed(true)} />;
  if (me.isError) {
    return (
      <main className="pt-[20vh]">
        <Failed error={me.error} onRetry={() => void me.refetch()} />
      </main>
    );
  }
  return (
    <main className="px-5 pt-[calc(16px+var(--safe-top))]" aria-busy="true">
      <h1 className="t-display mb-4 flex min-h-11 items-center">{t("shop.name")}</h1>
      <Late>
        <div className="flex flex-col gap-5">
          <Bone className="h-[46px] rounded-md" />
          <Bone className="aspect-[2/1] rounded-lg" />
          <GridSkeleton n={4} />
        </div>
      </Late>
    </main>
  );
}

function Stop({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center">
      <Empty title={title}>{children}</Empty>
    </main>
  );
}

function Screens() {
  return (
    <Router hook={useHashLocation}>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/catalog/:category?">{(p) => <Catalog category={p.category ?? null} />}</Route>
        <Route path="/search" component={Search} />
        <Route path="/product/:id">{(p) => <Product id={p.id} />}</Route>
        <Route path="/favorites" component={Favorites} />
        <Route path="/mia" component={Mia} />
        <Route path="/cart" component={Cart} />
        <Route path="/checkout" component={Checkout} />
        <Route path="/order-ok/:id">{(p) => <OrderOk id={p.id} />}</Route>
        <Route path="/pay/:id">{(p) => <Pay id={p.id} key={p.id} />}</Route>
        <Route path="/orders" component={Orders} />
        <Route path="/orders/:id">{(p) => <Order id={p.id} key={p.id} />}</Route>
        <Route path="/profile" component={Profile} />
        <Route path="/about" component={About} />
        <Route path="/admin/*?" component={Admin} />
        <Route>
          <Redirect to="/" replace />
        </Route>
      </Switch>
      <TabBar />
    </Router>
  );
}
