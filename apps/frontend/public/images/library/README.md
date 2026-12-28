# NUN ADVENTURE visual asset library

Local image files are served from `/images/library/`. They are editorial stock illustrations, not
NUN ADVENTURE trip evidence, inventory, vehicles, destinations, crew, or service offers. Their
source and context are recorded below and in `src/lib/visual-assets.ts`.

All new photographs in this directory were downloaded from Unsplash on 2026-12-03 as responsive
WebP files. Each source page identifies the photographer and states that the image is free to use
under the Unsplash License. The license permits commercial use, but it does not guarantee releases
for every recognizable person, trademark, or private property. Photos with visible people are used
only as general editorial travel imagery and never as team profiles or proof of NUN ADVENTURE work.

## Asset mapping

| Local file                          | Category and use                            | Route/context                                                                                         | Source, photographer, and use status                                                                                                                                                                                                                      |
| ----------------------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mountain-landscape-editorial.webp` | Mountain landscape and trail inspiration    | `/destinations`; catalogue is empty and photo is explicitly labeled Banff, Canada                     | [Unsplash photo](https://unsplash.com/photos/mountain-landscape-with-a-dirt-path-and-green-meadow-0kknemepBTw), Owen Roth; Unsplash License. Replace with verified NUN ADVENTURE destination photography before publishing destination-specific products. |
| `camping-mountain-night.webp`       | Mountain campsite, tent, night scene        | `/packages/open-trip/camping`                                                                         | [Unsplash photo](https://unsplash.com/photos/camping-tent-on-mountain-a1mVFtmmWjI), Sebastian Marx; photo is from Thaur, Austria; Unsplash License. Editorial only.                                                                                       |
| `camping-tent-desert.webp`          | Campsite and tent in a rocky landscape      | `/private-trip/request` unavailable state                                                             | [Unsplash photo](https://unsplash.com/photos/white-camping-tent-beside-mountain-3fJOXw1RbPo), Ben Duchac; photo is from Moab, United States; Unsplash License. Editorial only.                                                                            |
| `camping-hillside.webp`             | Woodland campsite and tents                 | Homepage and `/packages` trip pathway                                                                 | [Unsplash photo](https://unsplash.com/photos/green-dome-tent-on-hill-o3yKM6cz69I), Geronimo Giqueaux; Unsplash License. Source page does not establish a NUN ADVENTURE location.                                                                          |
| `hiking-trail-group.webp`           | Daytime hiking and mountain-trail context   | Homepage and `/packages` Tektok pathway; `/packages/open-trip/tektok`                                 | [Unsplash photo](https://unsplash.com/photos/people-hiking-on-mountain-during-daytime-a9SOJKClmcM), Amit Jagnade; photo is from Helvellyn, England; Unsplash License. Not a NUN ADVENTURE route or schedule.                                              |
| `hiking-boots-preparation.webp`     | Outdoor footwear and preparation            | `/faq` unavailable state                                                                              | [Unsplash photo](https://unsplash.com/photos/pair-of-hiking-boots-resting-on-the-ground-4hNdozd4ARc), Liana S; Unsplash License. Not an official equipment checklist or recommendation.                                                                   |
| `transport-van-editorial.webp`      | Adventure transport visual                  | Homepage and `/packages` Private Trip pathway; `/packages/private-trip`; `/contact` unavailable state | [Unsplash photo](https://unsplash.com/photos/a-van-parked-on-a-dirt-road-in-front-of-a-mountain-7b-CbzOh_aI), Leo_Visions; Unsplash License. Not a NUN ADVENTURE vehicle or transport offer.                                                              |
| `documentation-photographer.webp`   | Travel documentation and photography visual | `/gallery` unavailable state                                                                          | [Unsplash photo](https://unsplash.com/photos/a-person-holds-a-camera-capturing-a-mountain-landscape-gJhH53cOgKI), moniek van rosse; Unsplash License. Not NUN ADVENTURE trip documentation or crew.                                                       |

## Other existing local editorial assets

| Local file                           | Route/context                                             | Source and license                                                                                                                                                                           |
| ------------------------------------ | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `../editorial-mountain-sunrise.webp` | Homepage hero                                             | [resa cahya on Unsplash](https://unsplash.com/photos/mountain-under-orange-sky--qpeuAR2dPU); [Unsplash License](https://unsplash.com/license). Generic inspiration, not a named destination. |
| `../travel-planning.webp`            | Retained in the library for future planning/editorial use | [Matthew Henry on Burst](https://www.shopify.com/stock-photos/photos/young-woman-with-compass-and-notebook); [Burst terms](https://www.shopify.com/stock-photos/legal/terms).                |
| `../travel-journal.webp`             | `/packages` hero and `/blog` unavailable state            | [Matthew Henry on Burst](https://www.shopify.com/stock-photos/photos/flatlay-on-world-map); [Burst terms](https://www.shopify.com/stock-photos/legal/terms).                                 |

## Still needed

- Official, location-verified destination and trail photos for each confirmed product.
- Approved NUN ADVENTURE trip documentation and gallery submissions with publication consent.
- Team portraits. Demo directory cards are explicitly marked `DEMO`; the user has asked to defer
  generated DEMO portraits. Their portrait state is `PENDING_APPROVED_PORTRAIT`.
- Verified outdoor gear, rental inventory, merchandise, and actual transport-service imagery if
  those services are confirmed and receive public routes.
- Product-specific hero galleries, only after backend product/destination records exist.

No asset in this library establishes a route's suitability for Camping or Tektok, a safety status,
trip availability, operator capability, or an actual NUN ADVENTURE service.
