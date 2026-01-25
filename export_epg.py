import csv
import xml.etree.ElementTree as ET
import os

def export_to_csv(xml_file, csv_file):
    if not os.path.exists(xml_file):
        print(f"Error: {xml_file} not found.")
        return

    print(f"Parsing {xml_file}...")
    try:
        tree = ET.parse(xml_file)
        root = tree.getroot()
        
        with open(csv_file, mode='w', newline='', encoding='utf-8') as file:
            writer = csv.writer(file)
            writer.writerow(['Channel ID', 'Start Time', 'Stop Time', 'Title', 'Description'])
            
            count = 0
            for programme in root.findall('programme'):
                channel_id = programme.get('channel', '')
                start = programme.get('start', '')
                stop = programme.get('stop', '')
                title = programme.findtext('title', '')
                desc = programme.findtext('desc', '')
                
                writer.writerow([channel_id, start, stop, title, desc])
                count += 1
                
        print(f"Successfully exported {count} programs to {csv_file}")
    except Exception as e:
        print(f"Failed to parse XML: {e}")

def main():
    export_to_csv('epg.xml', 'epg_export.csv')

if __name__ == "__main__":
    main()
