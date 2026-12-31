export type TripType = 'OPEN' | 'PRIVATE';

export type TripExperience = 'CAMPING' | 'ONE_DAY_TRIP';

export type PackagePathway = {
  number: string;
  label: string;
  title: string;
  description: string;
  href: string;
  tripType: TripType;
  experience?: TripExperience;
};
