import React from 'react';
import { Outlet } from 'react-router-dom';

const Layout = () => {
  return (
    <div className="flex-1 min-h-0 flex flex-col w-full">
      <main className="flex-1 overflow-y-auto p-0 w-full">
        <div className="w-full [&_table]:w-full [&_table]:min-w-full [&_td]:py-2 [&_th]:py-2.5">
          <Outlet />
        </div>
      </main>
    </div>
  );
};

export default Layout;