CREATE TABLE destination_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  destination_id uuid NOT NULL,
  media_asset_id uuid NOT NULL,
  media_purpose varchar(32) NOT NULL DEFAULT 'CATALOG_CONTENT',
  usage_role varchar(24) NOT NULL DEFAULT 'COVER',
  alt_text varchar(500),
  caption varchar(500),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT destination_media_destination_fk
    FOREIGN KEY (destination_id) REFERENCES destinations(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT destination_media_asset_purpose_fk
    FOREIGN KEY (media_asset_id, media_purpose) REFERENCES media_assets(id, purpose) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT destination_media_catalog_purpose_ck CHECK (media_purpose = 'CATALOG_CONTENT'),
  CONSTRAINT destination_media_cover_role_ck CHECK (usage_role = 'COVER'),
  CONSTRAINT destination_media_sort_order_ck CHECK (sort_order >= 0),
  CONSTRAINT destination_media_destination_role_uq UNIQUE (destination_id, usage_role),
  CONSTRAINT destination_media_destination_asset_role_uq UNIQUE (destination_id, media_asset_id, usage_role)
);
CREATE INDEX destination_media_asset_idx ON destination_media(media_asset_id);

-- Least-privilege media workers must resolve and retain DestinationMedia associations.
GRANT SELECT ON destination_media TO media_delivery_manager, media_public_delivery, media_cleanup_worker;
