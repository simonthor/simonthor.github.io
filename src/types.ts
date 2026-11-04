export type PlanetData = {
    text: string;
    href: string;
    height: number;
    image: string;
    radius?: number;
    'width-rel'?: number;
};

export type AcademicLevel = {
    age?: number[];
    'high school'?: number[];
    university?: number[];
};

export type TipEntry = {
    name: string;
    links: string[];
    info: string | null;
    type: string[];
    subject: string;
    'academic level': AcademicLevel;
    season: string;
    months?: number[];
    archive?: boolean;
};

export type OSCategory =
    'real-os' | 'cloud-desktop' | 'browser-based' | 'app-layer' |
    'device-middleware' | 'infrastructure' | 'agent-platform' | 'industry-platform';

export type OSClaim = {
    name: string | null;
    quote: string | null;
    quoteUrl: string | null;
    category: OSCategory;
    note: string | null;
    evidenceUrl: string | null;
};

export type AIStartup = {
    id: string;
    name: string;
    website: string | null;
    logo: string | null;
    year: number | null;
    source: string;
    batch: string | null;
    hq: string | null;
    oneLiner: string;
    summary: string;
    industry: string;
    tags: string[];
    status: string | null;
    teamSize: number | null;
    profileUrl: string | null;
    os: OSClaim | null;
};
