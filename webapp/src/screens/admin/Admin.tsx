// The admin part: who may enter, and its routes (F-A1). The server checks every request itself.
import "./texts";
import { useEffect } from "react";
import { Redirect, Route, Switch } from "wouter";
import { useDemoView } from "../../api/admin";
import { useMe } from "../../api/queries";
import { Button } from "../../components/Button";
import { Screen } from "../../components/Screen";
import { Empty, Failed, Late, RowsSkeleton } from "../../components/States";
import { replace } from "../../lib/nav";
import { useT } from "../../texts";
import { AdminHome } from "./Home";
import { AdminDialog, AdminMia } from "./Dialogs";
import { AdminKb, AdminKbArticle } from "./Kb";
import { AdminMore } from "./More";
import { AdminCancel, AdminOrder, AdminShip } from "./Order";
import { AdminOrders } from "./Orders";
import { AdminBanners } from "./Banners";
import { AdminBroadcast, AdminBroadcasts } from "./Broadcasts";
import { AdminCategories } from "./Categories";
import { AdminProductEdit } from "./ProductEdit";
import { AdminProducts } from "./Products";
import { AdminPromo, AdminPromos } from "./Promos";
import { AdminStats } from "./Stats";
import { AdminSettings, AdminTeam } from "./Settings";
import { AdminStock } from "./Stock";

export function Admin() {
  const t = useT();
  const { data: me } = useMe();
  const { mutate, isError, error } = useDemoView();
  // Any door leads in: the profile, /admin in the bot, an order from a message. A visitor who looks as a buyer becomes the owner.
  const enter = me?.mode === "demo" && me.role === null;
  useEffect(() => {
    if (enter) mutate("owner");
  }, [enter, mutate]);

  if (enter) {
    return (
      <Screen>
        {isError ? (
          <Failed error={error} onRetry={() => mutate("owner")} />
        ) : (
          <Late>
            <RowsSkeleton />
          </Late>
        )}
      </Screen>
    );
  }
  if (!me?.role) {
    return (
      <Screen>
        <Empty title={t("err.no_access")}>
          <Button small onClick={() => replace("/")}>
            {t("err.home")}
          </Button>
        </Empty>
      </Screen>
    );
  }
  return (
    <Switch>
      <Route path="/admin" component={AdminHome} />
      <Route path="/admin/orders" component={AdminOrders} />
      <Route path="/admin/orders/:id">{(p) => <AdminOrder id={p.id} key={p.id} />}</Route>
      <Route path="/admin/orders/:id/ship">{(p) => <AdminShip id={p.id} />}</Route>
      <Route path="/admin/orders/:id/cancel">{(p) => <AdminCancel id={p.id} />}</Route>
      <Route path="/admin/stock" component={AdminStock} />
      <Route path="/admin/products" component={AdminProducts} />
      <Route path="/admin/products/new">{() => <AdminProductEdit id={null} />}</Route>
      <Route path="/admin/products/:id">{(p) => <AdminProductEdit id={p.id} key={p.id} />}</Route>
      <Route path="/admin/categories" component={AdminCategories} />
      <Route path="/admin/settings" component={AdminSettings} />
      <Route path="/admin/promos" component={AdminPromos} />
      <Route path="/admin/promos/new">{() => <AdminPromo id={null} />}</Route>
      <Route path="/admin/promos/:id">{(p) => <AdminPromo id={p.id} key={p.id} />}</Route>
      <Route path="/admin/banners" component={AdminBanners} />
      <Route path="/admin/broadcasts" component={AdminBroadcasts} />
      <Route path="/admin/broadcasts/new" component={AdminBroadcast} />
      <Route path="/admin/stats" component={AdminStats} />
      <Route path="/admin/team" component={AdminTeam} />
      <Route path="/admin/mia" component={AdminMia} />
      <Route path="/admin/dialogs">
        <Redirect to="/admin/mia" replace />
      </Route>
      <Route path="/admin/dialogs/:id">{(p) => <AdminDialog id={p.id} key={p.id} />}</Route>
      <Route path="/admin/kb" component={AdminKb} />
      <Route path="/admin/kb/new">{() => <AdminKbArticle id={null} />}</Route>
      <Route path="/admin/kb/:id">{(p) => <AdminKbArticle id={p.id} key={p.id} />}</Route>
      <Route path="/admin/more" component={AdminMore} />
      <Route>
        <Redirect to="/admin" replace />
      </Route>
    </Switch>
  );
}
