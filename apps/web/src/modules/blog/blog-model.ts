export type ArticleSection = { heading: string; paragraphs: string[] };

export type TravelArticle = {
  id: string;
  slug: string;
  title: string;
  category: string;
  excerpt: string;
  image: { src: string; alt: string };
  sections: ArticleSection[];
  status: 'SAMPLE';
};
