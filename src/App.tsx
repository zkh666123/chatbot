import { lazy, Suspense } from "react";

const SideBar = lazy(() => import("./components/SideBar/SideBar"));
const Main = lazy(() => import("./components/Main/Main"));

const App = () => {
  return (
    <Suspense fallback={<div style={{ padding: "20px" }}>Loading app...</div>}>
      <SideBar />
      <Main />
    </Suspense>
  );
};

export default App;
