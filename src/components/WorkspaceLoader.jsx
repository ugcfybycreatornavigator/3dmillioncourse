import React from 'react';
import BrandLogo from '../BrandLogo';
import './workspace-loader.css';

export default function WorkspaceLoader() {
  return (
    <div className="workspace-loader" role="status">
      <div className="workspace-loader__content">
        <BrandLogo width={184} />
        <div className="workspace-loader__track" aria-hidden="true" />
        <span>Getting everything ready…</span>
      </div>
    </div>
  );
}
