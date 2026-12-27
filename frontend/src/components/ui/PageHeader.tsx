import type { ReactNode } from "react";
import Breadcrumbs, { type Crumb } from "./Breadcrumbs";

export type { Crumb };

interface PageHeaderProps {
  title: string;
  description?: string;
  breadcrumbs?: Crumb[];
  /** Right-aligned actions, typically one primary Button. */
  actions?: ReactNode;
}

/** Page title block shared by dashboard and storefront pages. */
export default function PageHeader({ title, description, breadcrumbs, actions }: PageHeaderProps) {
  return (
    <header className="page-head">
      {breadcrumbs && breadcrumbs.length > 0 && <Breadcrumbs items={breadcrumbs} />}

      <div className="page-head__row">
        <div className="page-head__text">
          <h1 className="page-head__title">{title}</h1>
          {description && <p className="page-head__description">{description}</p>}
        </div>
        {actions && <div className="page-head__actions">{actions}</div>}
      </div>
    </header>
  );
}
