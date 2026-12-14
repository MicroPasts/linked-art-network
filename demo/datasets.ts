export const EUROPEAN_PAINTINGS_BUNDLE = {
  '@context': 'https://linked.art/ns/v1/linked-art.json',
  '@graph': [
    {
      id: 'https://data.getty.edu/museum/object/rembrandt-old-man',
      type: 'HumanMadeObject',
      _label: 'An Old Man in Military Costume (Rembrandt)',
      representation: [
        {
          type: 'VisualItem',
          digitally_shown_by: [
            {
              type: 'DigitalObject',
              access_point: [
                {
                  id: 'https://commons.wikimedia.org/wiki/Special:FilePath/An_Old_Man_in_Military_Costume_1630-1_Rembrandt.jpg?width=400',
                },
              ],
            },
          ],
        },
      ],
      produced_by: {
        type: 'Production',
        timespan: { type: 'TimeSpan', begin_of_the_begin: '1630-01-01', end_of_the_end: '1631-12-31' },
        carried_out_by: [
          {
            id: 'http://vocab.getty.edu/ulan/500011051',
            type: 'Person',
            _label: 'Rembrandt van Rijn',
            equivalent: [{ id: 'https://www.wikidata.org/entity/Q5598', type: 'Person' }],
          },
        ],
        took_place_at: [{ id: 'http://vocab.getty.edu/tgn/7006952', type: 'Place', _label: 'Leiden' }],
      },
      changed_ownership_through: [
        {
          id: 'urn:acq:rembrandt:1898',
          type: 'Acquisition',
          _label: 'Sale via Knoedler & Co.',
          timespan: { type: 'TimeSpan', begin_of_the_begin: '1898-01-01', end_of_the_end: '1898-12-31' },
          transferred_title_from: [{ id: 'urn:actor:marquess-lansdowne', type: 'Person', _label: 'Marquess of Lansdowne' }],
          transferred_title_to: [{ id: 'http://vocab.getty.edu/ulan/500317965', type: 'Person', _label: 'Henry Clay Frick' }],
          carried_out_by: [{ id: 'http://vocab.getty.edu/ulan/500304270', type: 'Group', _label: 'M. Knoedler & Co.' }],
        },
        {
          id: 'urn:acq:rembrandt:1978',
          type: 'Acquisition',
          _label: 'Getty Museum Acquisition',
          timespan: { type: 'TimeSpan', begin_of_the_begin: '1978-01-01', end_of_the_end: '1978-12-31' },
          transferred_title_from: [{ id: 'http://vocab.getty.edu/ulan/500317965', type: 'Person', _label: 'Henry Clay Frick' }],
          transferred_title_to: [{ id: 'http://vocab.getty.edu/ulan/500115988', type: 'Group', _label: 'J. Paul Getty Museum' }],
          carried_out_by: [{ id: 'http://vocab.getty.edu/ulan/500304008', type: 'Group', _label: 'Duveen Brothers' }],
        },
      ],
      current_owner: [{ id: 'http://vocab.getty.edu/ulan/500115988', type: 'Group', _label: 'J. Paul Getty Museum' }],
      current_location: [{ id: 'http://vocab.getty.edu/tgn/7023900', type: 'Place', _label: 'Los Angeles' }],
    },
    {
      id: 'https://data.nga.gov/object/vermeer-girl-red-hat',
      type: 'HumanMadeObject',
      _label: 'Girl with the Red Hat (Vermeer)',
      representation: [
        {
          type: 'VisualItem',
          digitally_shown_by: [
            {
              type: 'DigitalObject',
              access_point: [
                {
                  id: 'https://commons.wikimedia.org/wiki/Special:FilePath/Vermeer_-_Girl_with_a_Red_Hat.JPG?width=400',
                },
              ],
            },
          ],
        },
      ],
      produced_by: {
        type: 'Production',
        timespan: { type: 'TimeSpan', begin_of_the_begin: '1665-01-01', end_of_the_end: '1666-12-31' },
        carried_out_by: [
          {
            id: 'http://vocab.getty.edu/ulan/500032927',
            type: 'Person',
            _label: 'Johannes Vermeer',
            equivalent: [{ id: 'https://www.wikidata.org/entity/Q41264', type: 'Person' }],
          },
        ],
        took_place_at: [{ id: 'http://vocab.getty.edu/tgn/7006808', type: 'Place', _label: 'Delft' }],
      },
      changed_ownership_through: [
        {
          id: 'urn:acq:vermeer:1925',
          type: 'Acquisition',
          _label: 'Knoedler sale to Andrew Mellon',
          timespan: { type: 'TimeSpan', begin_of_the_begin: '1925-01-01', end_of_the_end: '1925-12-31' },
          transferred_title_from: [{ id: 'urn:actor:baron-schickler', type: 'Person', _label: 'Baron Arthur de Schickler' }],
          transferred_title_to: [{ id: 'http://vocab.getty.edu/ulan/500322405', type: 'Person', _label: 'Andrew W. Mellon' }],
          carried_out_by: [{ id: 'http://vocab.getty.edu/ulan/500304270', type: 'Group', _label: 'M. Knoedler & Co.' }],
        },
        {
          id: 'urn:acq:vermeer:1937',
          type: 'Acquisition',
          _label: 'Mellon Gift to National Gallery of Art',
          timespan: { type: 'TimeSpan', begin_of_the_begin: '1937-01-01', end_of_the_end: '1937-12-31' },
          transferred_title_from: [{ id: 'http://vocab.getty.edu/ulan/500322405', type: 'Person', _label: 'Andrew W. Mellon' }],
          transferred_title_to: [{ id: 'http://vocab.getty.edu/ulan/500115983', type: 'Group', _label: 'National Gallery of Art' }],
        },
      ],
      current_owner: [{ id: 'http://vocab.getty.edu/ulan/500115983', type: 'Group', _label: 'National Gallery of Art' }],
    },
    {
      id: 'https://data.rijksmuseum.nl/object/hals-merry-drinker',
      type: 'HumanMadeObject',
      _label: 'The Merry Drinker (Frans Hals)',
      representation: [
        {
          type: 'VisualItem',
          digitally_shown_by: [
            {
              type: 'DigitalObject',
              access_point: [
                {
                  id: 'https://commons.wikimedia.org/wiki/Special:FilePath/Frans_Hals_-_The_Merry_Drinker_-_WGA11095.jpg?width=400',
                },
              ],
            },
          ],
        },
      ],
      produced_by: {
        type: 'Production',
        timespan: { type: 'TimeSpan', begin_of_the_begin: '1628-01-01', end_of_the_end: '1630-12-31' },
        carried_out_by: [{ id: 'http://vocab.getty.edu/ulan/500027794', type: 'Person', _label: 'Frans Hals' }],
        took_place_at: [{ id: 'http://vocab.getty.edu/tgn/7006952', type: 'Place', _label: 'Leiden' }],
      },
      changed_ownership_through: [
        {
          id: 'urn:acq:hals:1816',
          type: 'Acquisition',
          _label: 'Six Collection to Rijksmuseum',
          timespan: { type: 'TimeSpan', begin_of_the_begin: '1816-01-01', end_of_the_end: '1816-12-31' },
          transferred_title_from: [{ id: 'urn:actor:jan-six', type: 'Person', _label: 'Jan Six Collection' }],
          transferred_title_to: [{ id: 'http://vocab.getty.edu/ulan/500246547', type: 'Group', _label: 'Rijksmuseum' }],
          carried_out_by: [{ id: 'http://vocab.getty.edu/ulan/500304008', type: 'Group', _label: 'Duveen Brothers' }],
        },
      ],
      current_owner: [{ id: 'http://vocab.getty.edu/ulan/500246547', type: 'Group', _label: 'Rijksmuseum' }],
    },
    {
      id: 'https://data.frick.org/object/rembrandt-polish-rider',
      type: 'HumanMadeObject',
      _label: 'The Polish Rider (Rembrandt)',
      representation: [
        {
          type: 'VisualItem',
          digitally_shown_by: [
            {
              type: 'DigitalObject',
              access_point: [
                {
                  id: 'https://commons.wikimedia.org/wiki/Special:FilePath/Rembrandt_-_De_Poolse_ruiter,_c.1655_(Frick_Collection).jpg?width=400',
                },
              ],
            },
          ],
        },
      ],
      produced_by: {
        type: 'Production',
        timespan: { type: 'TimeSpan', begin_of_the_begin: '1655-01-01', end_of_the_end: '1655-12-31' },
        carried_out_by: [{ id: 'http://vocab.getty.edu/ulan/500011051', type: 'Person', _label: 'Rembrandt van Rijn' }],
      },
      changed_ownership_through: [
        {
          id: 'urn:acq:polish-rider:1910',
          type: 'Acquisition',
          _label: 'Tarnowski to Frick via Knoedler',
          timespan: { type: 'TimeSpan', begin_of_the_begin: '1910-01-01', end_of_the_end: '1910-12-31' },
          transferred_title_from: [{ id: 'urn:actor:tarnowski', type: 'Person', _label: 'Count Zdzislaw Tarnowski' }],
          transferred_title_to: [{ id: 'http://vocab.getty.edu/ulan/500317965', type: 'Person', _label: 'Henry Clay Frick' }],
          carried_out_by: [{ id: 'http://vocab.getty.edu/ulan/500304270', type: 'Group', _label: 'M. Knoedler & Co.' }],
        },
      ],
      attributed_by: [
        {
          id: 'urn:attr:rembrandt-research',
          type: 'AttributeAssignment',
          _label: 'Rembrandt Research Project Attribution',
          timespan: { type: 'TimeSpan', begin_of_the_begin: '1997-01-01', end_of_the_end: '1997-12-31' },
          carried_out_by: [{ id: 'urn:group:rrp', type: 'Group', _label: 'Rembrandt Research Project' }],
        },
      ],
      current_owner: [{ id: 'http://vocab.getty.edu/ulan/500303594', type: 'Group', _label: 'The Frick Collection' }],
    },
  ],
};

export const ARCHAEOLOGICAL_EXCAVATION_BUNDLE = {
  '@context': 'https://linked.art/ns/v1/linked-art.json',
  '@graph': [
    {
      id: 'https://collection.britishmuseum.org/object/sutton-hoo-helmet',
      type: 'HumanMadeObject',
      _label: 'Sutton Hoo Helmet',
      representation: [
        {
          type: 'VisualItem',
          digitally_shown_by: [
            {
              type: 'DigitalObject',
              access_point: [
                {
                  id: 'https://commons.wikimedia.org/wiki/Special:FilePath/Sutton_Hoo_helmet_2016.png?width=400',
                },
              ],
            },
          ],
        },
      ],
      encountered_by: [
        {
          id: 'urn:excavation:sutton-hoo-1939',
          type: 'Encounter',
          _label: 'Sutton Hoo Mound 1 Excavation (1939)',
          timespan: { type: 'TimeSpan', begin_of_the_begin: '1939-05-01', end_of_the_end: '1939-08-31' },
          carried_out_by: [
            { id: 'https://www.wikidata.org/entity/Q4867128', type: 'Person', _label: 'Basil Brown' },
            { id: 'https://www.wikidata.org/entity/Q5081632', type: 'Person', _label: 'Charles Phillips' },
          ],
          took_place_at: [{ id: 'http://vocab.getty.edu/tgn/7011647', type: 'Place', _label: 'Sutton Hoo, Suffolk' }],
        },
      ],
      changed_ownership_through: [
        {
          id: 'urn:acq:sutton-hoo:1939',
          type: 'Acquisition',
          _label: 'Edith Pretty Gift to British Museum',
          timespan: { type: 'TimeSpan', begin_of_the_begin: '1939-09-01', end_of_the_end: '1939-09-30' },
          transferred_title_from: [{ id: 'https://www.wikidata.org/entity/Q5338656', type: 'Person', _label: 'Edith Pretty' }],
          transferred_title_to: [{ id: 'http://vocab.getty.edu/ulan/500125180', type: 'Group', _label: 'British Museum' }],
        },
      ],
      member_of: [{ id: 'urn:set:sutton-hoo-burial', type: 'Set', _label: 'Sutton Hoo Ship Burial Assemblage' }],
      current_owner: [{ id: 'http://vocab.getty.edu/ulan/500125180', type: 'Group', _label: 'British Museum' }],
    },
    {
      id: 'https://collection.britishmuseum.org/object/sutton-hoo-buckle',
      type: 'HumanMadeObject',
      _label: 'Sutton Hoo Great Gold Buckle',
      representation: [
        {
          type: 'VisualItem',
          digitally_shown_by: [
            {
              type: 'DigitalObject',
              access_point: [
                {
                  id: 'https://commons.wikimedia.org/wiki/Special:FilePath/Sutton_Hoo_belt_buckle.jpg?width=400',
                },
              ],
            },
          ],
        },
      ],
      encountered_by: [
        {
          id: 'urn:excavation:sutton-hoo-1939',
          type: 'Encounter',
          _label: 'Sutton Hoo Mound 1 Excavation (1939)',
          timespan: { type: 'TimeSpan', begin_of_the_begin: '1939-05-01', end_of_the_end: '1939-08-31' },
          carried_out_by: [
            { id: 'https://www.wikidata.org/entity/Q4867128', type: 'Person', _label: 'Basil Brown' },
            { id: 'https://www.wikidata.org/entity/Q5081632', type: 'Person', _label: 'Charles Phillips' },
          ],
          took_place_at: [{ id: 'http://vocab.getty.edu/tgn/7011647', type: 'Place', _label: 'Sutton Hoo, Suffolk' }],
        },
      ],
      changed_ownership_through: [
        {
          id: 'urn:acq:sutton-hoo-buckle:1939',
          type: 'Acquisition',
          _label: 'Edith Pretty Gift to British Museum',
          timespan: { type: 'TimeSpan', begin_of_the_begin: '1939-09-01', end_of_the_end: '1939-09-30' },
          transferred_title_from: [{ id: 'https://www.wikidata.org/entity/Q5338656', type: 'Person', _label: 'Edith Pretty' }],
          transferred_title_to: [{ id: 'http://vocab.getty.edu/ulan/500125180', type: 'Group', _label: 'British Museum' }],
        },
      ],
      member_of: [{ id: 'urn:set:sutton-hoo-burial', type: 'Set', _label: 'Sutton Hoo Ship Burial Assemblage' }],
      current_owner: [{ id: 'http://vocab.getty.edu/ulan/500125180', type: 'Group', _label: 'British Museum' }],
    },
    {
      id: 'https://collection.britishmuseum.org/object/verulamium-mosaic',
      type: 'HumanMadeObject',
      _label: 'Verulamium Sea-God Mosaic',
      representation: [
        {
          type: 'VisualItem',
          digitally_shown_by: [
            {
              type: 'DigitalObject',
              access_point: [
                {
                  id: 'https://commons.wikimedia.org/wiki/Special:FilePath/Sea_God_Mosaic,_160-190_AD,_Verulamium_Museum,_St_Albans_(14212743925).jpg?width=400',
                },
              ],
            },
          ],
        },
      ],
      encountered_by: [
        {
          id: 'urn:excavation:verulamium-1933',
          type: 'Encounter',
          _label: 'Verulamium Excavation (1933)',
          timespan: { type: 'TimeSpan', begin_of_the_begin: '1930-01-01', end_of_the_end: '1933-12-31' },
          carried_out_by: [
            { id: 'https://www.wikidata.org/entity/Q709218', type: 'Person', _label: 'Mortimer Wheeler' },
            { id: 'https://www.wikidata.org/entity/Q5081632', type: 'Person', _label: 'Charles Phillips' },
          ],
          took_place_at: [{ id: 'http://vocab.getty.edu/tgn/7011689', type: 'Place', _label: 'St Albans (Verulamium)' }],
        },
      ],
      current_owner: [{ id: 'http://vocab.getty.edu/ulan/500125180', type: 'Group', _label: 'British Museum' }],
    },
  ],
};
