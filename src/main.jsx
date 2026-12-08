import { Component, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';

// Shows the error message on screen instead of a blank page.
class ShowErrors extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <pre style={{ whiteSpace: 'pre-wrap', padding: 20 }}>
        Something went wrong. Send this message for help:{'\n\n'}{String(error.stack || error)}
      </pre>
    );
  }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ShowErrors>
      <App />
    </ShowErrors>
  </StrictMode>
);
