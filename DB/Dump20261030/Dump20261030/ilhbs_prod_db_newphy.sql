-- MySQL dump 10.13  Distrib 8.0.31, for Win64 (x86_64)
--
-- Host: localhost    Database: ilhbs_prod_db
-- ------------------------------------------------------
-- Server version	8.0.31

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `newphy`
--

DROP TABLE IF EXISTS `newphy`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `newphy` (
  `uniqid` bigint unsigned NOT NULL AUTO_INCREMENT,
  `unqbag` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `bagtag` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `phydte` date NOT NULL,
  `phytim` time NOT NULL,
  `etdchk` tinyint NOT NULL DEFAULT '1' COMMENT 'etd done or not',
  `etdres` bigint DEFAULT NULL,
  `cisfnm` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'cisf name',
  `airstf` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'airline escort name',
  `airpic` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'airline escort name',
  `idtype` tinyint NOT NULL DEFAULT '1',
  `iddata` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'id number',
  `seatno` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'seatno',
  `chckby` bigint unsigned NOT NULL,
  `usrlcn` bigint unsigned NOT NULL,
  `itmfnd` json NOT NULL COMMENT 'item found data',
  `hndnme` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'handover to name',
  `hndpic` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'handover to pic',
  `dpsnme` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'dispose to name',
  `dpspic` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'dispose to pic',
  `iswepn` tinyint unsigned NOT NULL DEFAULT '0',
  `wpndta` json NOT NULL COMMENT 'weapon data',
  `stkrid` bigint DEFAULT NULL COMMENT 'sticker uniqid',
  `stickr` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'sticker used',
  `bagdoc` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'document',
  `signur` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT 'signature',
  `remark` longtext COLLATE utf8mb4_unicode_ci,
  `bagstu` int NOT NULL DEFAULT '0' COMMENT 'bag status',
  `status` tinyint unsigned NOT NULL DEFAULT '0',
  `cretby` bigint unsigned NOT NULL DEFAULT '1',
  `mdfyby` bigint unsigned NOT NULL DEFAULT '1',
  `deltat` timestamp NULL DEFAULT NULL,
  `cretat` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `mdfyat` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `dectat` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'item detected at',
  `dectby` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'item detected by',
  PRIMARY KEY (`uniqid`),
  UNIQUE KEY `newphy_unqbag_unique` (`unqbag`),
  KEY `newphy_cretby_foreign` (`cretby`),
  KEY `newphy_chckby_foreign` (`chckby`),
  KEY `newphy_mdfyby_foreign` (`mdfyby`),
  CONSTRAINT `newphy_chckby_foreign` FOREIGN KEY (`chckby`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `newphy_cretby_foreign` FOREIGN KEY (`cretby`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `newphy_mdfyby_foreign` FOREIGN KEY (`mdfyby`) REFERENCES `usrtab` (`uniqid`)
) ENGINE=InnoDB AUTO_INCREMENT=2646 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-10-30 13:19:46
