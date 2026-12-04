"use client";

import { Component, type ReactNode } from "react";

interface RestoreGuardProps {
  /** Only a plan restored from sessionStorage is guarded; a fresh plan renders as usual. */
  active: boolean;
  /** Called once when a restored plan fails to render. */
  onFailed: () => void;
  children: ReactNode;
}

/**
 * A plan restored after a reload was written by an earlier version of the page
 * or edited in storage. If it cannot be rendered, it is dropped and the page
 * plans again instead of showing an error.
 */
export class RestoreGuard extends Component<RestoreGuardProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    if (!this.props.active) throw error;
    console.error("restored plan failed to render", error instanceof Error ? error.message : error);
    this.props.onFailed();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
