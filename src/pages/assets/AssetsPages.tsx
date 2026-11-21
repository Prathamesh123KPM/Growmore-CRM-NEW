import React from 'react';
import AssetsView from '../../components/AssetsView';

export function AllAssetsPage() {
  return <AssetsView initialFolderId="f_all" />;
}

export function BrochuresPage() {
  return <AssetsView initialFolderId="f_brochures" />;
}

export function FloorPlansPage() {
  return <AssetsView initialFolderId="f_floor" />;
}

export function PriceListsPage() {
  return <AssetsView initialFolderId="f_price" />;
}

export function ProjectGalleryPage() {
  return <AssetsView initialFolderId="f_gallery" />;
}
