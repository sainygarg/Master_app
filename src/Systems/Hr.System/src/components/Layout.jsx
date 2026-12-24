import React from 'react';
import { Outlet } from 'react-router-dom';

const Layout = () => {
  return (
    <div className="w-full">
      <div className="p-0 w-full">
        <div className="w-full [&_table]:w-full [&_table]:min-w-full [&_td]:py-2 [&_th]:py-2.5">
          <Outlet />
        </div>
      </div>
    </div>
  );
};

export default Layout;