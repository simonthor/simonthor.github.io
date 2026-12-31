import {useEffect, useMemo, useState} from 'react';
import type {ReactNode} from 'react';
import {useSearchParams} from 'react-router-dom';
import styled from 'styled-components';
import {Tooltip} from 'react-tooltip';
import startupsData from '../data/ai-startups.json';
import type {AIStartup, OSCategory} from '../types';

const startups = startupsData as AIStartup[];

/*
 * Colors are the dark-mode steps of a colorblind-validated categorical palette,
 * checked against the panel surface below. The category order runs from "real OS" to "pure metaphor".
 */
const surface = '#0b1530';
const textPrimary = '#f0efec';
const textSecondary = '#c3c2b7';
const textMuted = '#9a988f';
const hairline = 'rgba(255, 255, 255, 0.10)';

type CategoryInfo = {
    id: OSCategory;
    label: string;
    color: string;
    description: string;
};

const categories: CategoryInfo[] = [
    {id: 'real-os', label: 'Real OS', color: '#3987e5',
        description: 'Boots on hardware and manages it: its own kernel, or a Linux/Android distribution that ships as the device OS.'},
    {id: 'cloud-desktop', label: 'Cloud desktop', color: '#d95926',
        description: 'A hosted desktop or VM that you reach through a browser or an app. The OS underneath is stock Linux or Windows.'},
    {id: 'browser-based', label: 'Browser', color: '#199e70',
        description: 'Runs in, or is, a web browser: a desktop-like web app or a Chromium fork branded as an OS.'},
    {id: 'app-layer', label: 'App on top of an OS', color: '#c98500',
        description: 'A native app, assistant, launcher or voice layer that runs on macOS, Windows, iOS or Android.'},
    {id: 'device-middleware', label: 'Device middleware', color: '#d55181',
        description: 'A software stack for robots, drones, glasses or satellites that runs on top of a real OS (usually Linux), like ROS.'},
    {id: 'infrastructure', label: 'Infrastructure', color: '#008300',
        description: 'Cloud or developer infrastructure: inference runtimes, sandboxes or data platforms branded as an OS.'},
    {id: 'agent-platform', label: 'Agent platform', color: '#9085e9',
        description: 'A platform for building and orchestrating AI agents or automations, branded as an OS.'},
    {id: 'industry-platform', label: '"The OS for X" software', color: '#e66767',
        description: 'Business software for one industry or team. "Operating system" is a metaphor for an all-in-one web platform.'},
];
const categoryById = Object.fromEntries(categories.map((c) => [c.id, c])) as Record<OSCategory, CategoryInfo>;

const claims = startups.filter((s) => s.os !== null);
const realOS = claims.filter((s) => s.os.category === 'real-os');
const percent = (part: number, whole: number): string => `${(100 * part / whole).toFixed(1)}%`;

const years = [...new Set(startups.map((s) => s.year).filter((y) => y !== null))].sort();
const industries = [...new Set(startups.map((s) => s.industry))].sort();
const isYC = (s: AIStartup): boolean => s.source === 'Y Combinator';

const pageSize = 50;

const Panel = styled.section`
    background-color: ${surface};
    border: 1px solid ${hairline};
    border-radius: 8px;
    padding: 1rem 1.25rem;
    margin-bottom: 1.25rem;
    color: ${textPrimary};

    & h2 {
        font-size: 1.25rem;
        letter-spacing: 0;
        padding-bottom: 0;
    }
`;

const Caption = styled.p`
    color: ${textSecondary};
    font-size: 0.9rem;
`;

const Intro = styled.p`
    max-width: 60rem;
    margin: 0 auto 1rem auto !important;
    text-align: center;
    color: ${textSecondary};
`;

const Tabs = styled.nav`
    display: flex;
    justify-content: center;
    gap: 0.5rem;
    margin-bottom: 1.25rem;
    flex-wrap: wrap;
`;

const Tab = styled.button<{$active: boolean}>`
    font: inherit;
    cursor: pointer;
    padding: 0.5rem 1rem;
    border-radius: 999px;
    border: 1px solid ${({$active}) => $active ? textPrimary : hairline};
    background-color: ${({$active}) => $active ? textPrimary : surface};
    color: ${({$active}) => $active ? surface : textPrimary};
`;

const Tiles = styled.div`
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
    gap: 1rem;
    margin-bottom: 1.25rem;
`;

const Tile = styled(Panel)`
    margin-bottom: 0;

    & .value {
        font-size: 2.25rem;
        font-weight: 700;
    }

    & .label {
        color: ${textSecondary};
    }
`;

const ChartGrid = styled.div`
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(30rem, 100%), 1fr));
    gap: 0 1.25rem;
`;

const BarRow = styled.div<{$clickable?: boolean}>`
    display: grid;
    grid-template-columns: 11rem 1fr;
    align-items: center;
    gap: 0.75rem;
    padding: 0.3rem 0;
    cursor: ${({$clickable}) => $clickable ? 'pointer' : 'default'};
    border-radius: 4px;

    &:hover {
        background-color: ${({$clickable}) => $clickable ? 'rgba(255, 255, 255, 0.05)' : 'transparent'};
    }

    & .label {
        color: ${textSecondary};
        text-align: right;
        font-size: 0.9rem;
    }
`;

const BarTrack = styled.div`
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-variant-numeric: tabular-nums;
    font-size: 0.9rem;
`;

const Bar = styled.div<{$width: number; $color: string}>`
    width: ${({$width}) => $width}%;
    min-width: 3px;
    height: 1.1rem;
    background-color: ${({$color}) => $color};
    border-radius: 0 3px 3px 0;
`;

const Columns = styled.div`
    display: flex;
    align-items: flex-end;
    gap: 1rem;
    height: 12rem;
    padding-top: 1.5rem;
    border-bottom: 1px solid #383835;
`;

const Column = styled.div`
    flex: 1;
    height: 100%;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    align-items: center;
    font-size: 0.85rem;
    font-variant-numeric: tabular-nums;
    color: ${textPrimary};
`;

const ColumnBar = styled.div<{$height: number}>`
    width: 70%;
    max-width: 4rem;
    height: ${({$height}) => $height}%;
    background-color: #3987e5;
    border-radius: 3px 3px 0 0;
    margin-top: 0.25rem;
`;

const ColumnLabels = styled.div`
    display: flex;
    gap: 1rem;

    & span {
        flex: 1;
        text-align: center;
        color: ${textMuted};
        font-size: 0.85rem;
        padding-top: 0.25rem;
    }
`;

const Filters = styled.div`
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-bottom: 1rem;

    & input, & select {
        font: inherit;
        background-color: ${surface};
        color: ${textPrimary};
        border: 1px solid ${hairline};
        border-radius: 6px;
        padding: 0.4rem 0.6rem;
        max-width: 100%;
    }

    & input {
        flex: 1;
        min-width: 14rem;
    }
`;

const Table = styled.table`
    width: 100%;
    border-collapse: collapse;
    border: none !important;

    & th {
        background: none !important;
        color: ${textMuted} !important;
        font-family: inherit !important;
        font-weight: normal;
        font-size: 0.85rem;
        text-align: left;
        border-bottom: 1px solid ${hairline};
        padding: 0.5rem !important;
        white-space: nowrap;
    }

    & th button {
        font: inherit;
        color: inherit;
        background: none;
        border: none;
        cursor: pointer;
        padding: 0;
    }

    & td {
        border: none !important;
        border-bottom: 1px solid ${hairline} !important;
        padding: 0.5rem !important;
        vertical-align: top;
        font-size: 0.9rem;
    }

    & td.number {
        font-variant-numeric: tabular-nums;
    }

    & tbody tr {
        cursor: pointer;
    }

    & tbody tr:hover, & tbody tr:focus {
        background-color: rgba(255, 255, 255, 0.05);
        outline: none;
    }

    & .muted {
        color: ${textMuted};
    }
`;

const Pager = styled.div`
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-top: 0.75rem;
    color: ${textSecondary};

    & button {
        font: inherit;
        cursor: pointer;
        background-color: ${surface};
        color: ${textPrimary};
        border: 1px solid ${hairline};
        border-radius: 6px;
        padding: 0.3rem 0.8rem;
    }

    & button:disabled {
        cursor: default;
        opacity: 0.4;
    }
`;

const Chip = styled.button<{$active: boolean}>`
    font: inherit;
    font-size: 0.9rem;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.3rem 0.7rem;
    border-radius: 999px;
    border: 1px solid ${({$active}) => $active ? textPrimary : hairline};
    background-color: ${({$active}) => $active ? 'rgba(255, 255, 255, 0.12)' : surface};
    color: ${textPrimary};
`;

const Cards = styled.div`
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(19rem, 100%), 1fr));
    gap: 1rem;
`;

const Card = styled.button<{$color: string}>`
    font: inherit;
    text-align: left;
    cursor: pointer;
    color: ${textPrimary};
    background-color: ${surface};
    border: 1px solid ${hairline};
    border-left: 4px solid ${({$color}) => $color};
    border-radius: 8px;
    padding: 0.9rem 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;

    &:hover, &:focus-visible {
        border-color: ${textSecondary};
        border-left-color: ${({$color}) => $color};
    }

    & .name {
        font-weight: 700;
        font-size: 1.05rem;
    }

    & .meta {
        color: ${textMuted};
        font-size: 0.85rem;
    }

    & q {
        color: ${textSecondary};
        font-style: italic;
    }
`;

const BadgeWrapper = styled.span`
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    white-space: nowrap;
`;

const Dot = styled.span<{$color: string}>`
    display: inline-block;
    width: 0.65rem;
    height: 0.65rem;
    border-radius: 50%;
    background-color: ${({$color}) => $color};
    flex-shrink: 0;
`;

const Overlay = styled.div`
    position: fixed;
    inset: 0;
    background-color: rgba(0, 1, 21, 0.75);
    display: flex;
    justify-content: center;
    align-items: flex-start;
    overflow-y: auto;
    padding: 4rem 1rem;
    z-index: 1000;
`;

const Detail = styled(Panel)`
    position: relative;
    max-width: 46rem;
    width: 100%;
    padding: 1.5rem;

    & .close {
        position: absolute;
        top: 0.75rem;
        right: 0.75rem;
        font: inherit;
        font-size: 1.5rem;
        line-height: 1;
        cursor: pointer;
        background: none;
        border: none;
        color: ${textSecondary};
    }

    & .header {
        display: flex;
        gap: 1rem;
        align-items: center;
    }

    & img.logo {
        width: 3.5rem;
        height: 3.5rem;
        padding: 0;
        margin: 0;
        border: none;
        box-shadow: none;
        border-radius: 8px;
        background-color: white;
    }

    & dl {
        display: grid;
        grid-template-columns: max-content 1fr;
        gap: 0.3rem 1rem;
    }

    & dl dt {
        color: ${textMuted};
        font-weight: normal;
    }

    & dl dd {
        padding: 0;
        margin: 0;
        font-style: normal;
    }

    & blockquote {
        color: ${textSecondary};
        border-left-color: ${hairline};
        font-style: italic;
    }
`;

const Verdict = styled.div<{$color: string}>`
    border: 1px solid ${hairline};
    border-left: 4px solid ${({$color}) => $color};
    border-radius: 6px;
    padding: 0.75rem 1rem;
    margin: 0.5rem 0;

    & .title {
        font-weight: 700;
        font-size: 1.1rem;
    }
`;

const Methodology = styled.details`
    color: ${textSecondary};
    max-width: 60rem;
    margin: 0 auto 1.25rem auto;

    & summary {
        cursor: pointer;
        text-align: center;
        color: #63ADF2;
    }

    & li {
        margin-bottom: 0.4rem;
    }
`;

const Badge = ({startup}: {startup: AIStartup}) => {
    if (startup.os === null) {
        return <span style={{color: textMuted}}>No OS claim</span>;
    }
    const category = categoryById[startup.os.category];
    return (
        <BadgeWrapper>
            <Dot $color={category.color}/>
            {startup.os.category === 'real-os' ? 'Real OS' : `Not an OS: ${category.label}`}
        </BadgeWrapper>
    );
}

const ExternalLink = ({href, children}: {href: string | null; children: ReactNode}) => (
    href ? <a href={href} target='_blank' rel='noreferrer'>{children}</a> : <>{children}</>
);

type View = 'overview' | 'startups' | 'claims';

const Overview = ({showCategory}: {showCategory: (category: OSCategory) => void}) => {
    const categoryCounts = categories.map((c) => ({
        ...c,
        count: claims.filter((s) => s.os.category === c.id).length,
    }));
    const maxCategory = Math.max(...categoryCounts.map((c) => c.count));

    // Years with very few startups give noisy percentages, so they are left out of the chart
    const yearStats = years
        .map((year) => {
            const cohort = startups.filter((s) => s.year === year);
            return {year, total: cohort.length, claims: cohort.filter((s) => s.os !== null).length};
        })
        .filter((y) => y.total >= 20);
    const maxYearShare = Math.max(...yearStats.map((y) => y.claims / y.total));

    const industryStats = industries
        .map((industry) => {
            const group = startups.filter((s) => s.industry === industry);
            return {industry, total: group.length, claims: group.filter((s) => s.os !== null).length};
        })
        .filter((i) => i.claims > 0)
        .sort((a, b) => b.claims - a.claims)
        .slice(0, 8);
    const maxIndustry = Math.max(...industryStats.map((i) => i.claims));

    const funnel = [
        {label: 'AI startups', count: startups.length, color: '#5598e7'},
        {label: 'Claim to have an OS', count: claims.length, color: '#5598e7'},
        {label: 'Actually an OS', count: realOS.length, color: categoryById['real-os'].color},
    ];

    return (
        <>
            <Tiles>
                <Tile>
                    <div className='value'>{startups.length.toLocaleString('en-US')}</div>
                    <div className='label'>AI-focused startups founded since 2023</div>
                </Tile>
                <Tile>
                    <div className='value'>{claims.length}</div>
                    <div className='label'>describe their product as an "OS" ({percent(claims.length, startups.length)})</div>
                </Tile>
                <Tile>
                    <div className='value'>{realOS.length}</div>
                    <div className='label'>have built something that is actually an operating system ({percent(realOS.length, claims.length)} of claims)</div>
                </Tile>
                <Tile>
                    <div className='value'>{claims.length - realOS.length}</div>
                    <div className='label'>"OSes" that are really something else, like SaaS, agents or a browser</div>
                </Tile>
            </Tiles>

            <ChartGrid>
                <Panel>
                    <h2>From claim to kernel</h2>
                    <Caption>Number of startups at each step.</Caption>
                    {funnel.map((step) => (
                        <BarRow key={step.label}>
                            <span className='label'>{step.label}</span>
                            <BarTrack>
                                <Bar $width={88 * step.count / startups.length} $color={step.color}/>
                                {step.count.toLocaleString('en-US')}
                            </BarTrack>
                        </BarRow>
                    ))}
                </Panel>

                <Panel>
                    <h2>What the "OS" actually is</h2>
                    <Caption>Number of OS claims per category. Click a bar to see the companies.</Caption>
                    {categoryCounts.map((c) => (
                        <BarRow key={c.id} $clickable onClick={() => showCategory(c.id)}
                                data-tooltip-id='ai-os-tooltip'
                                data-tooltip-content={`${c.label}: ${c.description}`}>
                            <span className='label'>{c.label}</span>
                            <BarTrack>
                                <Bar $width={80 * c.count / maxCategory} $color={c.color}/>
                                {c.count}
                            </BarTrack>
                        </BarRow>
                    ))}
                </Panel>

                <Panel>
                    <h2>Share of startups claiming an OS, by year</h2>
                    <Caption>YC batch year, or founding year for non-YC startups. Hover for counts.</Caption>
                    <Columns>
                        {yearStats.map((y) => (
                            <Column key={y.year}
                                    data-tooltip-id='ai-os-tooltip'
                                    data-tooltip-content={`${y.year}: ${y.claims} of ${y.total} startups claim an OS`}>
                                {percent(y.claims, y.total)}
                                <ColumnBar $height={85 * (y.claims / y.total) / maxYearShare}/>
                            </Column>
                        ))}
                    </Columns>
                    <ColumnLabels>
                        {yearStats.map((y) => <span key={y.year}>{y.year}</span>)}
                    </ColumnLabels>
                </Panel>

                <Panel>
                    <h2>Industries with the most OS claims</h2>
                    <Caption>Number of startups claiming an OS. Hover for share of the industry.</Caption>
                    {industryStats.map((i) => (
                        <BarRow key={i.industry}
                                data-tooltip-id='ai-os-tooltip'
                                data-tooltip-content={`${i.industry}: ${i.claims} of ${i.total} startups (${percent(i.claims, i.total)})`}>
                            <span className='label'>{i.industry}</span>
                            <BarTrack>
                                <Bar $width={80 * i.claims / maxIndustry} $color='#5598e7'/>
                                {i.claims}
                            </BarTrack>
                        </BarRow>
                    ))}
                </Panel>
            </ChartGrid>

            <Panel>
                <h2>The ones that are real</h2>
                <Caption>
                    None of them wrote their own kernel: every real OS here is a Linux distribution or an Android build.
                </Caption>
                <Cards>
                    {realOS.map((s) => (
                        <ClaimCard key={s.id} startup={s}/>
                    ))}
                </Cards>
            </Panel>
        </>
    );
}

type SortKey = 'name' | 'year' | 'os';

const StartupTable = () => {
    const [, setSearchParams] = useSearchParams();
    const [search, setSearch] = useState<string>('');
    const [source, setSource] = useState<string>('all');
    const [year, setYear] = useState<string>('all');
    const [osFilter, setOSFilter] = useState<string>('all');
    const [industry, setIndustry] = useState<string>('all');
    const [sortKey, setSortKey] = useState<SortKey>('name');
    const [page, setPage] = useState<number>(0);

    const filtered = useMemo<AIStartup[]>(() => {
        const query = search.toLowerCase();
        const osRank = (s: AIStartup): number => s.os === null ? categories.length : categories.findIndex((c) => c.id === s.os.category);
        return startups
            .filter((s) => query === '' || `${s.name} ${s.oneLiner} ${s.tags.join(' ')}`.toLowerCase().includes(query))
            .filter((s) => source === 'all' || (source === 'yc') === isYC(s))
            .filter((s) => year === 'all' || s.year === Number(year))
            .filter((s) => industry === 'all' || s.industry === industry)
            .filter((s) => {
                switch (osFilter) {
                    case 'claims': return s.os !== null;
                    case 'none': return s.os === null;
                    case 'all': return true;
                    default: return s.os?.category === osFilter;
                }
            })
            .sort((a, b) => {
                if (sortKey === 'year') return (b.year ?? 0) - (a.year ?? 0) || a.name.localeCompare(b.name);
                if (sortKey === 'os') return osRank(a) - osRank(b) || a.name.localeCompare(b.name);
                return a.name.localeCompare(b.name);
            });
    }, [search, source, year, osFilter, industry, sortKey]);

    // Go back to the first page whenever the filters change
    useEffect(() => setPage(0), [search, source, year, osFilter, industry, sortKey]);

    const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
    const shown = filtered.slice(page * pageSize, (page + 1) * pageSize);
    const open = (id: string) => setSearchParams((params) => {
        params.set('company', id);
        return params;
    });

    return (
        <Panel>
            <Filters>
                <input type='search' placeholder='Search name, description or tag...' value={search}
                       onChange={(e) => setSearch(e.target.value)} aria-label='Search'/>
                <select value={source} onChange={(e) => setSource(e.target.value)} aria-label='Source'>
                    <option value='all'>All sources</option>
                    <option value='yc'>Y Combinator</option>
                    <option value='other'>Not Y Combinator</option>
                </select>
                <select value={year} onChange={(e) => setYear(e.target.value)} aria-label='Year'>
                    <option value='all'>All years</option>
                    {years.map((y) => <option key={y} value={y}>{y}</option>)}
                </select>
                <select value={osFilter} onChange={(e) => setOSFilter(e.target.value)} aria-label='OS claim'>
                    <option value='all'>Any OS claim</option>
                    <option value='claims'>Claims an OS</option>
                    <option value='none'>No OS claim</option>
                    {categories.map((c) => <option key={c.id} value={c.id}>OS claim: {c.label}</option>)}
                </select>
                <select value={industry} onChange={(e) => setIndustry(e.target.value)} aria-label='Industry'>
                    <option value='all'>All industries</option>
                    {industries.map((i) => <option key={i} value={i}>{i}</option>)}
                </select>
            </Filters>
            <Caption>{filtered.length.toLocaleString('en-US')} startups match. Click a row for details.</Caption>
            <div style={{overflowX: 'auto'}}>
                <Table>
                    <thead>
                        <tr>
                            <th><button onClick={() => setSortKey('name')}>Startup {sortKey === 'name' ? '▲' : ''}</button></th>
                            <th><button onClick={() => setSortKey('year')}>Year {sortKey === 'year' ? '▼' : ''}</button></th>
                            <th>Source</th>
                            <th>Industry</th>
                            <th><button onClick={() => setSortKey('os')}>"OS" verdict {sortKey === 'os' ? '▲' : ''}</button></th>
                        </tr>
                    </thead>
                    <tbody>
                        {shown.map((s) => (
                            <tr key={s.id} tabIndex={0} onClick={() => open(s.id)}
                                onKeyDown={(e) => e.key === 'Enter' && open(s.id)}>
                                <td>
                                    <strong>{s.name}</strong>
                                    <div className='muted'>{s.oneLiner}</div>
                                </td>
                                <td className='number'>{s.year ?? '?'}</td>
                                <td>{s.batch ? `YC ${s.batch}` : s.source}</td>
                                <td>{s.industry}</td>
                                <td><Badge startup={s}/></td>
                            </tr>
                        ))}
                    </tbody>
                </Table>
            </div>
            <Pager>
                <button disabled={page === 0} onClick={() => setPage(page - 1)}>← Previous</button>
                <span>Page {page + 1} of {pageCount}</span>
                <button disabled={page >= pageCount - 1} onClick={() => setPage(page + 1)}>Next →</button>
            </Pager>
        </Panel>
    );
}

const ClaimCard = ({startup}: {startup: AIStartup}) => {
    const [, setSearchParams] = useSearchParams();
    const category = categoryById[startup.os.category];
    return (
        <Card $color={category.color} onClick={() => setSearchParams((params) => {
            params.set('company', startup.id);
            return params;
        })}>
            <span className='name'>{startup.name}{startup.os.name && startup.os.name !== startup.name ? ` · ${startup.os.name}` : ''}</span>
            <span className='meta'>{startup.batch ? `YC ${startup.batch}` : `${startup.source}, ${startup.year ?? 'year unknown'}`} · {startup.industry}</span>
            {startup.os.quote ? <q>{startup.os.quote}</q> : null}
            <Badge startup={startup}/>
        </Card>
    );
}

const ClaimsGallery = ({category, setCategory}: {category: OSCategory | 'all'; setCategory: (c: OSCategory | 'all') => void}) => {
    const shown = categories.filter((c) => category === 'all' || c.id === category);
    return (
        <>
            <Filters>
                <Chip $active={category === 'all'} onClick={() => setCategory('all')}>
                    All claims ({claims.length})
                </Chip>
                {categories.map((c) => (
                    <Chip key={c.id} $active={category === c.id} onClick={() => setCategory(c.id)}>
                        <Dot $color={c.color}/>{c.label} ({claims.filter((s) => s.os.category === c.id).length})
                    </Chip>
                ))}
            </Filters>
            {shown.map((c) => {
                const group = claims.filter((s) => s.os.category === c.id);
                return group.length === 0 ? null : (
                    <Panel key={c.id}>
                        <h2><Dot $color={c.color}/> {c.label} ({group.length})</h2>
                        <Caption>{c.description}</Caption>
                        <Cards>
                            {group.map((s) => <ClaimCard key={s.id} startup={s}/>)}
                        </Cards>
                    </Panel>
                );
            })}
        </>
    );
}

const CompanyDetail = ({startup, close}: {startup: AIStartup; close: () => void}) => {
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [close]);

    const category = startup.os ? categoryById[startup.os.category] : null;
    return (
        <Overlay onClick={close}>
            <Detail onClick={(e) => e.stopPropagation()} role='dialog' aria-label={startup.name}>
                <button className='close' onClick={close} aria-label='Close'>×</button>
                <div className='header'>
                    {startup.logo ? <img className='logo' src={startup.logo} alt=''/> : null}
                    <div>
                        <h2 style={{margin: 0}}>{startup.name}</h2>
                        <div style={{color: textSecondary}}>{startup.oneLiner}</div>
                    </div>
                </div>

                <p>{startup.summary}</p>

                <dl>
                    <dt>Website</dt>
                    <dd>{startup.website ? <ExternalLink href={startup.website}>{startup.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}</ExternalLink> : 'Unknown'}</dd>
                    <dt>Source</dt>
                    <dd><ExternalLink href={startup.profileUrl}>{startup.batch ? `Y Combinator ${startup.batch}` : startup.source}</ExternalLink></dd>
                    <dt>{isYC(startup) ? 'Batch year' : 'Founded'}</dt>
                    <dd>{startup.year ?? 'Unknown'}</dd>
                    {startup.hq ? <><dt>Location</dt><dd>{startup.hq}</dd></> : null}
                    <dt>Industry</dt>
                    <dd>{startup.industry}</dd>
                    {startup.status ? <><dt>Status</dt><dd>{startup.status}{startup.teamSize ? `, ${startup.teamSize} ${startup.teamSize === 1 ? 'employee' : 'employees'}` : ''}</dd></> : null}
                    {startup.tags.length > 0 ? <><dt>Tags</dt><dd>{startup.tags.join(', ')}</dd></> : null}
                </dl>

                <h3>Does it claim to have built an OS?</h3>
                {startup.os === null ? (
                    <p>No. We found no description of the product as an "OS" or "operating system" in its {isYC(startup) ? 'YC profile or on its homepage' : 'public material'}.</p>
                ) : (
                    <>
                        <p>Yes{startup.os.name ? <>, it calls it <strong>{startup.os.name}</strong></> : null}:</p>
                        {startup.os.quote ? (
                            <blockquote>
                                “{startup.os.quote}” {startup.os.quoteUrl ? <ExternalLink href={startup.os.quoteUrl}>(source)</ExternalLink> : null}
                            </blockquote>
                        ) : null}
                        <h3>Is it really an OS?</h3>
                        <Verdict $color={category.color}>
                            <div className='title'>
                                <BadgeWrapper><Dot $color={category.color}/>{startup.os.category === 'real-os' ? 'Yes, it is a real OS' : `No, it is: ${category.label}`}</BadgeWrapper>
                            </div>
                            <p style={{marginBottom: 0}}>{startup.os.note}</p>
                            {startup.os.evidenceUrl ? <p style={{marginBottom: 0}}><ExternalLink href={startup.os.evidenceUrl}>Evidence</ExternalLink></p> : null}
                        </Verdict>
                        <Caption>{category.label}: {category.description}</Caption>
                    </>
                )}
            </Detail>
        </Overlay>
    );
}

const AIOS = () => {
    const [searchParams, setSearchParams] = useSearchParams();
    const view = (searchParams.get('view') ?? 'overview') as View;
    const category = (searchParams.get('category') ?? 'all') as OSCategory | 'all';
    const selected = startups.find((s) => s.id === searchParams.get('company'));

    const setParam = (key: string, value: string | null) => setSearchParams((params) => {
        if (value === null) {
            params.delete(key);
        } else {
            params.set(key, value);
        }
        return params;
    });

    // Replaces the history entry of the popup, so that the back button does not open it again
    const closeDetail = () => setSearchParams((params) => {
        params.delete('company');
        return params;
    }, {replace: true});

    const tabs: {id: View; label: string}[] = [
        {id: 'overview', label: 'Overview'},
        {id: 'startups', label: `All startups (${startups.length.toLocaleString('en-US')})`},
        {id: 'claims', label: `OS claims (${claims.length})`},
    ];

    return (
        <>
            <h1>Everyone is building an OS</h1>
            <Intro>
                A lot of AI startups say they are building an "operating system". This dashboard tracks
                AI-focused startups founded since 2023, which of them claim to have built an OS, and
                whether it really is one, or a web app, an agent platform or a browser with "OS" in its name.
            </Intro>

            <Methodology>
                <summary>How was this made?</summary>
                <ul>
                    <li><strong>Startups.</strong> All Y Combinator companies from the batches Winter 2023 and later
                        (via the <a href='https://github.com/yc-oss/api'>yc-oss</a> mirror of the YC directory, November 2026)
                        whose YC tags or description are about AI, plus non-YC AI startups founded in 2023 or later found through
                        funding news and startup lists. For YC companies, the year is the batch year, so some Winter 2023 companies
                        were founded in 2022.</li>
                    <li><strong>OS claims.</strong> The YC description, YC Launch posts and homepage of every company were searched for "operating system"
                        and product names ending in "OS". Every match was checked by hand, and false positives like iOS, POS,
                        WorkOS customer logos and "works on any operating system" were removed. Non-YC startups were checked by searching
                        their websites and press coverage.</li>
                    <li><strong>Verdict.</strong> Something counts as a <em>real OS</em> if it boots on hardware and manages it: either its own kernel
                        or a Linux/Android distribution that ships as the device's OS. Everything else was put in the category that best
                        describes what the product actually runs on.</li>
                    <li><strong>Limitations.</strong> Homepages that only render text with JavaScript may hide claims, and the
                        "OS for X" verdicts are based on how the product is described rather than an audit of each one.
                        The descriptions of YC companies are written by the companies themselves.</li>
                </ul>
            </Methodology>

            <Tabs>
                {tabs.map((t) => (
                    <Tab key={t.id} $active={view === t.id} onClick={() => setParam('view', t.id)}>{t.label}</Tab>
                ))}
            </Tabs>

            {view === 'overview' ? (
                <Overview showCategory={(c) => setSearchParams((params) => {
                    params.set('view', 'claims');
                    params.set('category', c);
                    return params;
                })}/>
            ) : null}
            {/* Only hidden, so that the search text and filters are still there when coming back to this tab */}
            <div hidden={view !== 'startups'}><StartupTable/></div>
            {view === 'claims' ? (
                <ClaimsGallery category={category} setCategory={(c) => setParam('category', c === 'all' ? null : c)}/>
            ) : null}

            {selected ? <CompanyDetail startup={selected} close={closeDetail}/> : null}
            <Tooltip id='ai-os-tooltip' place='top' variant='dark' positionStrategy='fixed'
                     style={{zIndex: 9999, maxWidth: '22rem'}}/>
        </>
    );
}

export default AIOS;
