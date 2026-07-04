import { Component, ReactNode } from "react";

interface Props { children: ReactNode; }
interface State { hasError: boolean; error: Error | null; errorInfo: string | null; }

/**
 * Global error boundary — displays any React runtime error in the UI
 * instead of silently breaking the subtree. Includes stack trace + reset.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null, errorInfo: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, errorInfo: null };
  }

  componentDidCatch(error: Error, errorInfo: { componentStack: string }) {
    this.setState({ errorInfo: errorInfo.componentStack });
    console.error("[ErrorBoundary]", error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div style={{
        minHeight: "100vh",
        padding: "1.5rem",
        backgroundColor: "#0A0A0B",
        color: "#fff",
        fontFamily: "system-ui, -apple-system, sans-serif",
        overflowY: "auto",
      }}>
        <div style={{ maxWidth: 640, margin: "0 auto" }}>
          <div style={{
            display: "inline-block",
            fontSize: 10,
            letterSpacing: "0.2em",
            textTransform: "uppercase",
            color: "#00D9FF",
            border: "1px solid rgba(0, 217, 255, 0.4)",
            padding: "4px 10px",
            borderRadius: 12,
            marginBottom: 16,
          }}>
            Runtime error caught
          </div>

          <h1 style={{ fontSize: 20, fontWeight: 600, marginBottom: 8 }}>
            Something broke in the UI.
          </h1>
          <p style={{ fontSize: 13, color: "rgba(255,255,255,0.6)", marginBottom: 20, lineHeight: 1.6 }}>
            A React error surfaced during render. The details below tell us exactly what.
          </p>

          <div style={{
            backgroundColor: "rgba(255,255,255,0.03)",
            border: "1px solid rgba(255,255,255,0.08)",
            borderRadius: 8,
            padding: 12,
            marginBottom: 12,
          }}>
            <div style={{ fontSize: 9, textTransform: "uppercase", letterSpacing: "0.15em", color: "rgba(255,255,255,0.4)", marginBottom: 6 }}>
              Error message
            </div>
            <pre style={{
              fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
              fontSize: 12,
              color: "#ff6b6b",
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
              margin: 0,
            }}>
              {this.state.error?.message ?? "Unknown error"}
            </pre>
          </div>

          {this.state.error?.stack && (
            <div style={{
              backgroundColor: "rgba(255,255,255,0.03)",
              border: "1px solid rgba(255,255,255,0.08)",
              borderRadius: 8,
              padding: 12,
              marginBottom: 12,
            }}>
              <div style={{ fontSize: 9, textTransform: "uppercase", letterSpacing: "0.15em", color: "rgba(255,255,255,0.4)", marginBottom: 6 }}>
                Stack trace
              </div>
              <pre style={{
                fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                fontSize: 10,
                color: "rgba(255,255,255,0.7)",
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
                margin: 0,
                maxHeight: 240,
                overflowY: "auto",
              }}>
                {this.state.error.stack}
              </pre>
            </div>
          )}

          {this.state.errorInfo && (
            <div style={{
              backgroundColor: "rgba(255,255,255,0.03)",
              border: "1px solid rgba(255,255,255,0.08)",
              borderRadius: 8,
              padding: 12,
              marginBottom: 20,
            }}>
              <div style={{ fontSize: 9, textTransform: "uppercase", letterSpacing: "0.15em", color: "rgba(255,255,255,0.4)", marginBottom: 6 }}>
                Component stack
              </div>
              <pre style={{
                fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                fontSize: 10,
                color: "rgba(255,255,255,0.7)",
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
                margin: 0,
                maxHeight: 200,
                overflowY: "auto",
              }}>
                {this.state.errorInfo}
              </pre>
            </div>
          )}

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              onClick={this.handleReset}
              style={{
                backgroundColor: "#00D9FF",
                color: "#0A0A0B",
                border: "none",
                borderRadius: 8,
                padding: "10px 16px",
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Try again
            </button>
            <button
              onClick={this.handleReload}
              style={{
                backgroundColor: "transparent",
                color: "#fff",
                border: "1px solid rgba(255,255,255,0.15)",
                borderRadius: 8,
                padding: "10px 16px",
                fontSize: 13,
                fontWeight: 500,
                cursor: "pointer",
              }}
            >
              Reload page
            </button>
          </div>
        </div>
      </div>
    );
  }
}
