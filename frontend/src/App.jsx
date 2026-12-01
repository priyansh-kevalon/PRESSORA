import { BrowserRouter } from "react-router-dom";
import ErrorBoundary from "./components/common/ErrorBoundary.jsx";
import AppRouter from "./routes/AppRouter.jsx";

const App = () => (
  <ErrorBoundary>
    <BrowserRouter>
      <AppRouter />
    </BrowserRouter>
  </ErrorBoundary>
);

export default App;
