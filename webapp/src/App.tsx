// App shell: hash routes of the five main tabs (05-design §4, §5).
import { Redirect, Route, Router, Switch } from "wouter";
import { useHashLocation } from "wouter/use-hash-location";
import { TabBar } from "./components/TabBar";
import { TabScreen } from "./screens/TabScreen";

export function App() {
  return (
    <Router hook={useHashLocation}>
      <Switch>
        <Route path="/">
          <TabScreen title="shop.name" />
        </Route>
        <Route path="/catalog">
          <TabScreen title="tab.catalog" />
        </Route>
        <Route path="/mia">
          <TabScreen title="tab.mia" />
        </Route>
        <Route path="/cart">
          <TabScreen title="tab.cart" />
        </Route>
        <Route path="/profile">
          <TabScreen title="tab.profile" />
        </Route>
        <Route>
          <Redirect to="/" replace />
        </Route>
      </Switch>
      <TabBar />
    </Router>
  );
}
