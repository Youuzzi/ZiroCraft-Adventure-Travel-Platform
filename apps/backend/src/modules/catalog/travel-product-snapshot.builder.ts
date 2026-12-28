import { ConflictException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { PrismaService } from '@zirocraft/database';
import {
  TravelProductSnapshotRegistry,
  type TravelProductDraftSnapshot,
} from './travel-product-snapshot.registry.js';

type SnapshotExecutor = Pick<PrismaService, '$queryRawUnsafe' | '$executeRawUnsafe'>;
/** Builds one immutable public snapshot from normalized catalog source rows. */
@Injectable()
export class TravelProductSnapshotBuilder {
  constructor(private readonly registry: TravelProductSnapshotRegistry) {}

  async build(
    tx: SnapshotExecutor,
    productId: string,
    revisionId: string,
    editorial: TravelProductDraftSnapshot,
  ) {
    const [
      destinations,
      experienceCategories,
      facilities,
      requirements,
      safetyNotices,
      packages,
      media,
    ] = await Promise.all([
      tx.$queryRawUnsafe<Array<{ id: string; slug: string; name: string; region: string | null }>>(
        `SELECT d.id, d.slug, d.name, d.region FROM product_destinations pd
         JOIN destinations d ON d.id = pd.destination_id
         WHERE pd.travel_product_id = $1::uuid AND d.status = 'ACTIVE' ORDER BY d.name, d.id`,
        productId,
      ),
      tx.$queryRawUnsafe<Array<{ id: string; slug: string; name: string }>>(
        `SELECT c.id, c.slug, c.name FROM product_experiences pe
         JOIN experience_categories c ON c.id = pe.experience_category_id
         WHERE pe.travel_product_id = $1::uuid AND c.status = 'ACTIVE' ORDER BY c.name, c.id`,
        productId,
      ),
      tx.$queryRawUnsafe<
        Array<{
          name: string;
          description: string | null;
          is_included: boolean;
          sort_order: number;
        }>
      >(
        'SELECT name, description, is_included, sort_order FROM product_facilities WHERE travel_product_id = $1::uuid ORDER BY sort_order, id',
        productId,
      ),
      tx.$queryRawUnsafe<
        Array<{
          title: string;
          description: string | null;
          is_mandatory: boolean;
          sort_order: number;
        }>
      >(
        'SELECT title, description, is_mandatory, sort_order FROM product_requirements WHERE travel_product_id = $1::uuid ORDER BY sort_order, id',
        productId,
      ),
      tx.$queryRawUnsafe<
        Array<{ title: string; content: string; severity: string; sort_order: number }>
      >(
        'SELECT title, content, severity, sort_order FROM product_safety_notices WHERE travel_product_id = $1::uuid ORDER BY sort_order, id',
        productId,
      ),
      tx.$queryRawUnsafe<
        Array<{
          id: string;
          code: string;
          name: string;
          description: string | null;
          terms: string | null;
          pricing_unit: string;
          currency: string;
        }>
      >(
        `SELECT id, code, name, description, terms, pricing_unit, trim(currency) AS currency
         FROM price_packages WHERE travel_product_id = $1::uuid AND is_active = TRUE AND is_public = TRUE
         ORDER BY code, id`,
        productId,
      ),
      tx.$queryRawUnsafe<
        Array<{
          media_asset_id: string;
          usage_role: string;
          sort_order: number;
          alt_text: string | null;
          caption: string | null;
        }>
      >(
        `SELECT media_asset_id, usage_role, sort_order, alt_text, caption FROM product_media
         WHERE travel_product_id = $1::uuid ORDER BY sort_order, usage_role, media_asset_id`,
        productId,
      ),
    ]);

    const destinationSnapshots = destinations.map((destination) => ({
      id: destination.id,
      slug: destination.slug,
      name: destination.name,
      region: destination.region,
    }));

    const packageSnapshots = await Promise.all(
      packages.map(async (pkg) => {
        const [tiers, inclusions, exclusions, meetingPoints, addOnRows, itineraryRows] =
          await Promise.all([
            tx.$queryRawUnsafe<
              Array<{
                id: string;
                min_participants: number;
                max_participants: number | null;
                base_amount: string;
              }>
            >(
              `SELECT id, min_participants, max_participants, trunc(base_amount)::text AS base_amount
           FROM price_package_tiers WHERE price_package_id = $1::uuid ORDER BY min_participants, id`,
              pkg.id,
            ),
            tx.$queryRawUnsafe<
              Array<{ title: string; description: string | null; sort_order: number }>
            >(
              `SELECT title, description, sort_order FROM package_inclusions
           WHERE price_package_id = $1::uuid AND is_active = TRUE ORDER BY sort_order, id`,
              pkg.id,
            ),
            tx.$queryRawUnsafe<
              Array<{ title: string; description: string | null; sort_order: number }>
            >(
              `SELECT title, description, sort_order FROM package_exclusions
           WHERE price_package_id = $1::uuid AND is_active = TRUE ORDER BY sort_order, id`,
              pkg.id,
            ),
            tx.$queryRawUnsafe<
              Array<{
                id: string;
                code: string;
                name: string;
                address: string;
                amount: string;
                currency: string;
              }>
            >(
              `SELECT mp.id, mp.code, mp.name, mp.address, trunc(pmp.amount)::text AS amount, trim(pmp.currency) AS currency
           FROM package_meeting_point_prices pmp JOIN meeting_points mp ON mp.id = pmp.meeting_point_id
           WHERE pmp.price_package_id = $1::uuid AND mp.is_active = TRUE ORDER BY mp.name, mp.id`,
              pkg.id,
            ),
            tx.$queryRawUnsafe<
              Array<{
                product_add_on_id: string;
                add_on_id: string;
                code: string;
                name: string;
                pricing_unit: string;
                unit_amount: string;
                currency: string;
                min_quantity: number;
                max_quantity: number | null;
                eligible_departure_ids: string[];
              }>
            >(
              `SELECT pa.id AS product_add_on_id, a.id AS add_on_id, a.code, a.name, a.pricing_unit,
                  trunc(COALESCE(pa.price_override, a.base_amount))::text AS unit_amount, trim(a.currency) AS currency,
                  pa.min_quantity, pa.max_quantity,
                  COALESCE(array_agg(e.departure_id ORDER BY e.departure_id)
                    FILTER (WHERE e.departure_id IS NOT NULL AND e.is_available = TRUE), ARRAY[]::uuid[])::text[] AS eligible_departure_ids
           FROM product_add_ons pa JOIN add_ons a ON a.id = pa.add_on_id
           JOIN product_add_on_eligibilities e ON e.product_add_on_id = pa.id AND e.price_package_id = $1::uuid
           WHERE pa.travel_product_id = $2::uuid AND pa.is_available = TRUE AND a.is_active = TRUE
           GROUP BY pa.id, a.id, a.code, a.name, a.pricing_unit, pa.price_override, a.base_amount,
                    a.currency, pa.min_quantity, pa.max_quantity ORDER BY a.name, a.id`,
              pkg.id,
              productId,
            ),
            tx.$queryRawUnsafe<
              Array<{ id: string; title: string; summary: string | null; duration_days: number }>
            >(
              `SELECT id, title, summary, duration_days FROM itinerary_variants
           WHERE travel_product_id = $1::uuid AND price_package_id = $2::uuid AND is_active = TRUE ORDER BY title, id`,
              productId,
              pkg.id,
            ),
          ]);

        const itineraries = await Promise.all(
          itineraryRows.map(async (itinerary) => {
            const days = await tx.$queryRawUnsafe<
              Array<{ id: string; day_number: number; title: string; description: string | null }>
            >(
              `SELECT id, day_number, title, description FROM itinerary_days
           WHERE itinerary_variant_id = $1::uuid ORDER BY day_number`,
              itinerary.id,
            );
            const daySnapshots = await Promise.all(
              days.map(async (day) => {
                const items = await tx.$queryRawUnsafe<
                  Array<{
                    sort_order: number;
                    time_label: string | null;
                    title: string;
                    description: string | null;
                  }>
                >(
                  `SELECT sort_order, time_label, title, description FROM itinerary_items
             WHERE itinerary_day_id = $1::uuid ORDER BY sort_order, id`,
                  day.id,
                );
                return {
                  dayNumber: day.day_number,
                  title: day.title,
                  description: day.description,
                  items: items.map((item) => ({
                    sortOrder: item.sort_order,
                    timeLabel: item.time_label,
                    title: item.title,
                    description: item.description,
                  })),
                };
              }),
            );
            return {
              id: itinerary.id,
              title: itinerary.title,
              summary: itinerary.summary,
              durationDays: itinerary.duration_days,
              days: daySnapshots,
            };
          }),
        );

        return {
          id: pkg.id,
          code: pkg.code,
          name: pkg.name,
          description: pkg.description,
          terms: pkg.terms,
          pricingUnit: pkg.pricing_unit,
          currency: pkg.currency,
          tiers: tiers.map((t) => ({
            id: t.id,
            minParticipants: t.min_participants,
            maxParticipants: t.max_participants,
            unitAmount: t.base_amount,
          })),
          inclusions: inclusions.map((row) => ({
            title: row.title,
            description: row.description,
            sortOrder: row.sort_order,
          })),
          exclusions: exclusions.map((row) => ({
            title: row.title,
            description: row.description,
            sortOrder: row.sort_order,
          })),
          meetingPoints: meetingPoints.map((p) => ({
            id: p.id,
            code: p.code,
            name: p.name,
            address: p.address,
            additionalFeePerParticipant: p.amount,
            currency: p.currency,
          })),
          addOns: addOnRows.map((a) => ({
            productAddOnId: a.product_add_on_id,
            addOnId: a.add_on_id,
            code: a.code,
            name: a.name,
            pricingUnit: a.pricing_unit,
            unitAmount: a.unit_amount,
            currency: a.currency,
            minQuantity: a.min_quantity,
            maxQuantity: a.max_quantity,
            eligibleDepartureIds: a.eligible_departure_ids,
          })),
          itineraries,
        };
      }),
    );

    const snapshot = {
      schemaVersion: editorial.schemaVersion,
      templateVersion: editorial.templateVersion,
      content: {
        ...editorial.content,
        facilities: facilities.length
          ? facilities.map((row) => ({
              name: row.name,
              description: row.description,
              isIncluded: row.is_included,
            }))
          : (editorial.content.facilities ?? []),
        requirements: requirements.length
          ? requirements.map((row) => ({
              title: row.title,
              description: row.description,
              isMandatory: row.is_mandatory,
            }))
          : (editorial.content.requirements ?? []),
        safetyNotices: safetyNotices.length
          ? safetyNotices.map((row) => ({
              title: row.title,
              content: row.content,
              severity: row.severity,
            }))
          : (editorial.content.safetyNotices ?? []),
      },
      ...(editorial.seo ? { seo: editorial.seo } : {}),
      participantRequirements: editorial.participantRequirements ?? {
        registeredAddressRequired: false,
      },
      destinations: destinationSnapshots,
      experienceCategories,
      packages: packageSnapshots,
    };

    let validated: Record<string, unknown>;
    try {
      validated = this.registry.validatePublished(snapshot);
    } catch (error) {
      throw new ConflictException({
        code: error instanceof Error ? error.message : 'TRAVEL_PRODUCT_SNAPSHOT_INVALID',
      });
    }

    for (const row of media) {
      await tx.$executeRawUnsafe(
        `INSERT INTO travel_product_revision_media
           (id, travel_product_revision_id, media_asset_id, usage_role, sort_order, alt_text, caption)
         VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7)
         ON CONFLICT (travel_product_revision_id, media_asset_id, usage_role) DO NOTHING`,
        randomUUID(),
        revisionId,
        row.media_asset_id,
        row.usage_role,
        row.sort_order,
        row.alt_text,
        row.caption,
      );
      const pinned = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        `SELECT id FROM travel_product_revision_media
         WHERE travel_product_revision_id = $1::uuid AND media_asset_id = $2::uuid AND usage_role = $3`,
        revisionId,
        row.media_asset_id,
        row.usage_role,
      );
      if (!pinned[0])
        throw new ConflictException({ code: 'TRAVEL_PRODUCT_REVISION_MEDIA_PIN_FAILED' });
    }
    return validated;
  }
}
